import { NextResponse } from 'next/server'
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { parseWalletAmount } from '../../lib/walletAmount'
import { parseNotification } from '../../lib/notificationParser'

export const dynamic = 'force-dynamic'

// Приём оплат из «Быстрых команд» iPhone. Два режима:
//  • Wallet:        { token, amount, merchant, timestamp? }  — триггер Wallet (оплата через Apple Pay);
//  • Уведомление:   { token, text, source? }                 — push банка (Kaspi, Freedom…), текст разбирается здесь.
// Ключ проверяется в базе функциями add_wallet_transaction / log_wallet_event. Секретных ключей Supabase
// на сервере не нужно — только публичный anon-ключ. Каждое событие пишется в журнал (виден в приложении).

export async function GET() {
  return NextResponse.json({ ok: true, service: 'finik-wallet' })
}

async function logEvent(db: SupabaseClient, token: string, source: string, raw: string, status: string, txId: string | null): Promise<boolean | null> {
  const { data, error } = await db.rpc('log_wallet_event', { p_token: token, p_source: source, p_raw: raw, p_status: status, p_tx_id: txId })
  if (error) return null // журнала нет (SQL не обновлён) — не мешаем основной работе
  return data === true
}

export async function POST(req: Request) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Нужен JSON в теле запроса' }, { status: 400 })
  }

  const auth = req.headers.get('authorization') || ''
  const token = String(body.token ?? (auth.startsWith('Bearer ') ? auth.slice(7) : '')).trim()
  if (!token) return NextResponse.json({ ok: false, error: 'Не указан ключ (token)' }, { status: 401 })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return NextResponse.json({ ok: false, error: 'Сервер не настроен' }, { status: 500 })
  const db = createClient(url, anon, { auth: { persistSession: false } })

  const text = typeof body.text === 'string' ? body.text : ''
  // Режим уведомления — когда есть поле text (даже пустое: ручной запуск ▶ команды без уведомления)
  const notificationMode = body.amount === undefined && typeof body.text === 'string'
  const source = notificationMode ? String(body.source || 'notification').slice(0, 30) : 'wallet'

  let amount: number | null
  let merchant: string
  let raw: string
  let isIncome = false

  if (notificationMode) {
    raw = text
    const parsed = parseNotification(text)
    if (parsed.kind === 'ignored') {
      const valid = await logEvent(db, token, source, raw, `пропущено: ${parsed.reason}`, null)
      if (valid === false) return NextResponse.json({ ok: false, error: 'Неверный ключ' }, { status: 401 })
      return NextResponse.json({ ok: true, ignored: true, reason: parsed.reason })
    }
    amount = parsed.amount
    merchant = parsed.merchant
    isIncome = parsed.kind === 'income'
  } else {
    amount = parseWalletAmount(body.amount)
    merchant = String(body.merchant ?? body.name ?? '').trim().slice(0, 200)
    const card = String(body.card ?? '').trim().slice(0, 60)
    // Название карты пишем в журнал: по нему видно, почему платёж попал (или не попал) на нужный счёт
    raw = `${JSON.stringify(body.amount)} · ${merchant || 'без названия'} · карта: ${card || 'не передана'}`
    if (amount === null) {
      // Пустая сумма — почти всегда ручной запуск команды (▶), а не сбой: в журнале это «пропущено», а не «ошибка»
      const empty = body.amount === undefined || body.amount === null || body.amount === ''
      // Сначала ключ: иначе ручной запуск команды (▶, без суммы) выглядел бы «успешной» проверкой даже с неверным ключом
      const valid = await logEvent(db, token, source, raw, empty ? 'пропущено: пустая сумма (ручной запуск ▶?)' : 'ошибка: не удалось разобрать сумму', null)
      if (valid === false) return NextResponse.json({ ok: false, error: 'Неверный ключ' }, { status: 401 })
      return NextResponse.json({ ok: false, error: `Не удалось разобрать сумму: ${JSON.stringify(body.amount)}` }, { status: 400 })
    }
  }

  // Время оплаты: из команды (ISO-строка или миллисекунды), иначе — сейчас. Сильно «чужое» время игнорируем.
  let ts = Date.now()
  const rawTs = body.timestamp
  const parsedTs = typeof rawTs === 'number' ? rawTs : typeof rawTs === 'string' ? Date.parse(rawTs) : NaN
  if (Number.isFinite(parsedTs) && Math.abs(parsedTs - ts) < 2 * 24 * 3600 * 1000) ts = Math.round(parsedTs)

  // p_source отправляем только для уведомлений: старая 4-параметровая версия функции продолжает работать для Wallet
  const args: Record<string, unknown> = { p_token: token, p_amount: amount, p_merchant: merchant, p_ts: ts }
  if (notificationMode) args.p_source = 'notification'
  if (isIncome) args.p_kind = 'income' // только для поступлений: расходы работают и со старой версией функции
  // Банк/карта для выбора счёта: у уведомлений это source (kaspi, freedom…), у Wallet — название карты
  let bank = (notificationMode ? source : String(body.card ?? '')).trim().slice(0, 60)
  // SuperCard — карта Freedom: в названии карты слова «freedom» может не быть
  if (/super\s*card/i.test(bank) && !/freedom/i.test(bank)) bank = `${bank} freedom`
  if (bank) args.p_bank = bank
  let { data, error } = await db.rpc('add_wallet_transaction', args)
  // SQL ещё не обновлён (функция без p_bank) — повторяем без выбора счёта, операция не теряется
  if (error && args.p_bank && /could not find the function|schema cache/i.test(error.message || '')) {
    delete args.p_bank
    ;({ data, error } = await db.rpc('add_wallet_transaction', args))
  }

  if (error) {
    const msg = error.message || ''
    if (/invalid token/i.test(msg)) return NextResponse.json({ ok: false, error: 'Неверный ключ' }, { status: 401 })
    if (/does not exist|could not find the function|schema cache/i.test(msg)) {
      return NextResponse.json({ ok: false, error: 'В Supabase не выполнен SQL для автоматизации (supabase-wallet.sql)' }, { status: 500 })
    }
    await logEvent(db, token, source, raw, `ошибка: ${msg}`.slice(0, 190), null)
    return NextResponse.json({ ok: false, error: msg || 'Ошибка сохранения' }, { status: 500 })
  }

  // Функция возвращает id уже существующей операции, если это дубль (в id зашито время и источник «w-»/«n-»)
  const idStr = String(data)
  const idm = idStr.match(/^([wn])-(\d+)-/)
  const duplicate = !!idm && (idm[1] !== (notificationMode ? 'n' : 'w') || Number(idm[2]) !== ts)
  const label = `${amount} ₸ · ${merchant || 'без названия'}`
  const created = isIncome ? `создан доход: ${label}` : `создана: ${label}`
  await logEvent(db, token, source, raw, duplicate ? `дубль: уже учтена · ${label}` : created, idStr)
  return NextResponse.json({ ok: true, id: data, duplicate, income: isIncome, amount, merchant })
}
