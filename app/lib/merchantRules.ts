import { Transaction, Category } from './types'
import { UNSORTED_CATEGORY_ID, UNSORTED_INCOME_CATEGORY_ID } from './data'

// Запоминание категории по магазину: один раз разнесли «magnum.af28.kso-2» в «Еда» — следующие
// оплаты Magnum (с любого терминала) попадают туда сами.

export type RuleKind = 'expense' | 'income'

export interface MerchantRule {
  key: string          // нормализованное название: слова через пробел
  category: string     // id категории
  kind: RuleKind
  name: string         // как магазин назывался при запоминании (для показа в списке)
}

// Слова, которые не отличают магазины: организационные формы, служебные слова терминала и города.
const STOP = new Set([
  'ip', 'ип', 'ao', 'ао', 'too', 'тоо', 'ooo', 'ооо', 'llp', 'llc', 'ltd', 'co', 'kz', 'kso', 'kassa', 'касса',
  'pos', 'terminal', 'терминал', 'office', 'офис', 'shop', 'store', 'магазин', 'filial', 'филиал',
  'almaty', 'алматы', 'astana', 'астана', 'shymkent', 'шымкент', 'aktobe', 'актобе', 'aktau', 'актау',
  'karaganda', 'караганда', 'kazakhstan', 'казахстан',
])

const NON_WORD = /[^a-zа-яёәғқңөұүһі0-9]+/gi

// Для расходов важны первые два слова («yandex go» ≠ «yandex eda»), для доходов — только имя
// отправителя: после него идёт свободный комментарий («Рахат С.: Рақмет!»).
export function merchantTokens(name: string, kind: RuleKind): string[] {
  const tokens = (name || '')
    .toLowerCase()
    .split(NON_WORD)
    .filter(t => t.length > 1 && !/\d/.test(t) && !STOP.has(t))
  return tokens.slice(0, kind === 'income' ? 1 : 2)
}

// Слова совпадают, если одно название — начало другого: «magnum» ≈ «magnum almaty»
function compatible(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false
  return true
}

export function findRule(rules: MerchantRule[], name: string, kind: RuleKind): MerchantRule | undefined {
  const tokens = merchantTokens(name, kind)
  let best: MerchantRule | undefined
  let bestLen = 0
  for (const r of rules) {
    if (r.kind !== kind) continue
    const rt = r.key.split(' ')
    if (compatible(rt, tokens) && rt.length >= bestLen) { best = r; bestLen = rt.length } // конкретнее — приоритетнее
  }
  return best
}

// Добавляет/обновляет правило. Возвращает тот же массив, если запоминать нечего.
export function learnRule(rules: MerchantRule[], name: string, category: string, kind: RuleKind): MerchantRule[] {
  const tokens = merchantTokens(name, kind)
  if (tokens.length === 0) return rules
  const key = tokens.join(' ')
  const rule: MerchantRule = { key, category, kind, name: name.trim().slice(0, 60) }
  return [...rules.filter(r => !(r.kind === kind && r.key === key)), rule]
}

const categoryFits = (cat: Category | undefined, kind: RuleKind) =>
  !!cat && (kind === 'income' ? cat.group === 'income' : cat.group !== 'income')

// Применяет правила к неразобранным операциям. changed — только те, что изменились.
export function applyRules(txs: Transaction[], rules: MerchantRule[], categories: Category[]): { txs: Transaction[]; changed: Transaction[] } {
  if (rules.length === 0) return { txs, changed: [] }
  const changed: Transaction[] = []
  const result = txs.map(t => {
    const kind: RuleKind | null =
      t.categoryId === UNSORTED_CATEGORY_ID ? 'expense' : t.categoryId === UNSORTED_INCOME_CATEGORY_ID ? 'income' : null
    if (!kind || !t.note) return t
    const rule = findRule(rules, t.note, kind)
    if (!rule || !categoryFits(categories.find(c => c.id === rule.category), kind)) return t
    const next = { ...t, categoryId: rule.category }
    changed.push(next)
    return next
  })
  return { txs: changed.length ? result : txs, changed }
}
