import { Account } from './types'
import { DEPOSIT_ACCOUNT_ID } from './storage'

// Накопления (депозит) показываются отдельно от карт и не попадают в верхнюю полосу
export const isSavings = (a: Account): boolean => a.savings ?? a.id === DEPOSIT_ACCOUNT_ID

export function newAccountId(): string {
  return 'acc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
}

export interface AccountStyle { card: string; dot: string }

const RED: AccountStyle = { card: 'from-red-600 to-red-900', dot: 'bg-red-500' }
const GREEN: AccountStyle = { card: 'from-green-600 to-green-900', dot: 'bg-green-500' }
const GOLD: AccountStyle = { card: 'from-amber-500 to-yellow-800', dot: 'bg-amber-500' }
const SLATE: AccountStyle = { card: 'from-slate-500 to-slate-800', dot: 'bg-slate-400' }
const PALETTE: AccountStyle[] = [
  { card: 'from-blue-600 to-blue-900', dot: 'bg-blue-500' },
  { card: 'from-purple-600 to-purple-900', dot: 'bg-purple-500' },
  { card: 'from-teal-600 to-teal-900', dot: 'bg-teal-500' },
  { card: 'from-orange-500 to-orange-800', dot: 'bg-orange-500' },
  { card: 'from-pink-600 to-pink-900', dot: 'bg-pink-500' },
]

// Цвет карточки счёта: Kaspi — красный, Freedom — зелёный, накопления — золотой, наличные — серый,
// остальные — стабильный цвет по id (не меняется при добавлении других карт)
export function accountStyle(a: Account): AccountStyle {
  const hint = `${a.bank || ''} ${a.name}`.toLowerCase()
  if (/kaspi|каспи/.test(hint)) return RED
  if (/freedom|фридом|фрідом/.test(hint)) return GREEN
  if (isSavings(a)) return GOLD
  if (/cash|налич/.test(hint)) return SLATE
  let h = 0
  for (const ch of a.id) h = (h * 31 + ch.charCodeAt(0)) % 997
  return PALETTE[h % PALETTE.length]
}
