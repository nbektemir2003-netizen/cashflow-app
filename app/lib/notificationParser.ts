// Разбор текста push-уведомления банка (Kaspi, Freedom и др.), которое «Быстрые команды» присылают
// в приложение. Формат у банков разный и может меняться, поэтому разбор осторожный: если это не похоже
// на оплату/списание — уведомление пропускается (и видно в журнале), а не превращается в расход.

export type ParsedNotification =
  | { kind: 'expense'; amount: number; merchant: string }
  | { kind: 'income'; amount: number; merchant: string } // merchant — отправитель/источник
  | { kind: 'ignored'; reason: string }

// Буквы без флага u (его нет в целевой сборке): русские, латинские и казахские
const LETTER = 'A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі'
const UPPER = 'A-ZА-ЯЁӘҒҚҢӨҰҮҺІ'
const CURRENCY = '(?:₸|тг\\.?|тенге|тнг|kzt)'
// «5 400,00 ₸», «5,400.00 KZT» и «₸ 5 400»
const AMOUNT_AFTER = new RegExp(`(\\d[\\d\\s.,]*\\d|\\d)\\s*${CURRENCY}`, 'gi')
const AMOUNT_BEFORE = new RegExp(`${CURRENCY}\\s*(\\d[\\d\\s.,]*\\d|\\d)`, 'gi')

const BALANCE_WORDS = /(доступно|баланс|остаток|остатки|на счету|лимит|available|balance)/i
const DECLINED = /(отклонен|отказ|недостаточно средств|не прошл|declined|failed|rejected)/i
// Не считаем ни расходом, ни доходом: кэшбэк, бонусы, возвраты покупок, начисления
const NOT_MONEY = /(кэшбэк|кешбэк|cashback|бонус|возврат|refund|начислен)/i
// Входящие деньги: «Пополнение: 100 ₸ / Рахат С.» (так Kaspi показывает входящий перевод)
// \b в JS не работает с кириллицей, поэтому конец слова проверяем через (?=\s|[:.,;]|$)
const INCOME = /(пополнени|поступлен|поступил|зачислен|перевод\s+от(?=\s|[:.,;]|$)|вам\s+перевели|получен[оа]?\s+перевод|перевод\s+получен|вы\s+получили|входящ|incoming|credit)/i
const EXPENSE = /(покупк|оплат|платёж|платеж|списан|снят(?:ие|о)|вы\s+перевели|перевод\s+на(?=\s|[:.,;]|$)|purchase|payment|withdraw|debit|\bqr\b)/i
const BARE_TRANSFER = /перевод/i
// Не трата денег: перекладывание между своими счетами и реклама переводов
const OWN_TRANSFER = /между\s+(?:своими\s+)?счетами|на\s+сво[йю]\s+(?:сч[её]т|карт)|переводы[^.]*без\s+комисси|без\s+комисси[^.]*переводы/i

function toNumber(raw: string): number | null {
  let s = raw.replace(/\s/g, '')
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.')
  if (lastComma !== -1 && lastDot !== -1) {
    const dec = lastComma > lastDot ? ',' : '.'
    s = s.split(dec === ',' ? '.' : ',').join('').replace(dec, '.')
  } else if (lastComma !== -1 || lastDot !== -1) {
    const sep = lastComma !== -1 ? ',' : '.'
    const parts = s.split(sep)
    if (parts.length > 2 || parts[parts.length - 1].length === 3) s = parts.join('')
    else s = parts.join('.')
  }
  const n = parseFloat(s)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

interface AmountHit { value: number; start: number; end: number }

function findAmounts(text: string): AmountHit[] {
  const hits: AmountHit[] = []
  for (const re of [AMOUNT_AFTER, AMOUNT_BEFORE]) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      const v = toNumber(m[1])
      if (v !== null) hits.push({ value: v, start: m.index, end: m.index + m[0].length })
    }
  }
  return hits.sort((a, b) => a.start - b.start)
}

// Убирает из названия мусор: маски карт, даты/время, служебные слова
function cleanMerchant(s: string): string {
  let r = s
    .replace(/(?:карт[аыу]?\s*)?[*•]+\s*\d{4}/gi, ' ')
    .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(new RegExp(CURRENCY, 'gi'), ' ')
    .replace(/^\s*(?:в|на|по|от|at|in|to|from|для)\s+/i, '')
    .replace(/^[\s:;,.\-—–]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  r = r.replace(/[\s:;,+\-−—–]+$/, '')
  // Точка в конце — это конец предложения, кроме инициала ("Айгуль К.")
  if (r.endsWith('.') && !new RegExp(`(^|\\s)[${UPPER}]\\.$`).test(r)) r = r.replace(/\.+$/, '')
  return r.slice(0, 60)
}

// Проезд по QR в Onay: push приходит без суммы («Билет Onay. Оплата проезда»), а Kaspi об оплате по QR
// уведомление на экран не присылает. Записываем фиксированный тариф. Если Onay начнёт писать сумму,
// сработает обычный разбор ниже и возьмёт её из текста.
export const ONAY_FARE = 120
const ONAY_RIDE = /onay[\s\S]*оплата\s+проезда|оплата\s+проезда[\s\S]*onay/i

// «Перевод» без других слов — исходящий (расход) у любого банка. Входящие банки называют иначе:
// «Пополнение», «Поступление», «Перевод от…», «Вам перевели» (см. INCOME).
export function parseNotification(input: string): ParsedNotification {
  const text = (input || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) return { kind: 'ignored', reason: 'пустой текст' }

  if (ONAY_RIDE.test(text) && !DECLINED.test(text) && findAmounts(text).length === 0) {
    return { kind: 'expense', amount: ONAY_FARE, merchant: 'Onay · проезд' }
  }

  if (DECLINED.test(text)) return { kind: 'ignored', reason: 'платёж отклонён' }
  if (NOT_MONEY.test(text)) return { kind: 'ignored', reason: 'кэшбэк, бонус или возврат — не доход и не расход' }

  // Сумма операции — первая сумма, перед которой нет слов про остаток/баланс
  const hit = findAmounts(text).find(a => !BALANCE_WORDS.test(text.slice(Math.max(0, a.start - 14), a.start)))
  // Знак вплотную к сумме надёжнее слов: Freedom пишет «Перевод Имя / -500 ₸ / … Списано с SuperCard»
  const sign = hit ? text.slice(0, hit.start).match(/(?:^|\s)([+\-−–])$/)?.[1] : undefined

  // Явные слова оплаты важнее: «Оплата: пополнение мобильного» — это расход, а не доход
  const saysExpense = EXPENSE.test(text)
  const isExpense = sign ? sign !== '+' : saysExpense
  const isIncome = sign ? sign === '+' : !saysExpense && INCOME.test(text)
  const isTransfer = BARE_TRANSFER.test(text)
  if (isTransfer && OWN_TRANSFER.test(text)) return { kind: 'ignored', reason: 'перевод между своими счетами или реклама' }
  if (!isIncome && !isExpense && !isTransfer) return { kind: 'ignored', reason: 'нет признаков оплаты, списания или поступления' }
  if (!hit) return { kind: 'ignored', reason: 'не найдена сумма с валютой' }

  // Название: сначала текст после суммы (до «Доступно/Баланс»), затем — между ключевым словом и суммой
  const afterRaw = text.slice(hit.end)
  const balIdx = afterRaw.search(BALANCE_WORDS)
  let merchant = cleanMerchant(balIdx === -1 ? afterRaw : afterRaw.slice(0, balIdx))
  if (!merchant) {
    const before = text.slice(0, hit.start)
    const kw = before.match(isIncome ? INCOME : EXPENSE)
    let from = kw ? (kw.index ?? 0) + kw[0].length : 0
    while (kw && from < before.length && new RegExp(`[${LETTER}]`).test(before[from])) from++ // дочитать слово: «оплат» → «оплата»
    const between = before.slice(from)
    merchant = cleanMerchant(between.replace(/на\s+сумму/gi, ' '))
  }
  merchant = merchant.replace(/^перевод(?:\s+|$)/i, '')
  return { kind: isIncome ? 'income' : 'expense', amount: hit.value, merchant }
}

// Остаток карты из уведомления: «Доступно 2 465 677,38 ₸», «Доступно: 82 897,53 ₸», «Баланс 5 000 KZT».
// «Лимит» сюда не входит: это не остаток денег.
export function parseBankBalance(input: string): number | null {
  const text = (input || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ')
  const hit = findAmounts(text).find(a => /(доступно|баланс|остаток|на счету|available|balance)\s*:?\s*$/i.test(text.slice(Math.max(0, a.start - 16), a.start)))
  return hit ? hit.value : null
}
