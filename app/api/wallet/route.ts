import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { parseWalletAmount } from '../../lib/walletAmount'

export const dynamic = 'force-dynamic'

// Приём оплат из «Быстрых команд» iPhone (триггер Wallet).
// Запрос: POST JSON { token, amount, merchant, card?, timestamp? }.
// Ключ (token) проверяется в базе функцией add_wallet_transaction, которая и создаёт операцию
// в категории «Неразобранные». Секретных ключей Supabase на сервере не нужно — только публичный anon-ключ.

export async function GET() {
  return NextResponse.json({ ok: true, service: 'finik-wallet' })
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

  const amount = parseWalletAmount(body.amount)
  if (amount === null) {
    return NextResponse.json({ ok: false, error: `Не удалось разобрать сумму: ${JSON.stringify(body.amount)}` }, { status: 400 })
  }

  const merchant = String(body.merchant ?? body.name ?? '').trim().slice(0, 200)

  // Время оплаты: из команды (ISO-строка или миллисекунды), иначе — сейчас. Сильно «чужое» время игнорируем.
  let ts = Date.now()
  const raw = body.timestamp
  const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Date.parse(raw) : NaN
  if (Number.isFinite(parsed) && Math.abs(parsed - ts) < 2 * 24 * 3600 * 1000) ts = Math.round(parsed)

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return NextResponse.json({ ok: false, error: 'Сервер не настроен' }, { status: 500 })

  const supabase = createClient(url, anon, { auth: { persistSession: false } })
  const { data, error } = await supabase.rpc('add_wallet_transaction', {
    p_token: token,
    p_amount: amount,
    p_merchant: merchant,
    p_ts: ts,
  })

  if (error) {
    const msg = error.message || ''
    if (/invalid token/i.test(msg)) return NextResponse.json({ ok: false, error: 'Неверный ключ' }, { status: 401 })
    if (/does not exist|could not find the function|schema cache/i.test(msg)) {
      return NextResponse.json({ ok: false, error: 'В Supabase не выполнен SQL для автоматизации (supabase-wallet.sql)' }, { status: 500 })
    }
    return NextResponse.json({ ok: false, error: msg || 'Ошибка сохранения' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, id: data, amount, merchant })
}
