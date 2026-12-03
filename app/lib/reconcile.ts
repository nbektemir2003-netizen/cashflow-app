// Сверка с банком: в уведомлениях Kaspi, Freedom и др. есть строка «Доступно … ₸». Сравниваем её с остатком
// карты в приложении и только ПРЕДУПРЕЖДАЕМ о расхождении — сами остатки никогда не меняем.
import { Account, Category, Transaction, Transfer } from './types'
import { computeAccountBalance } from './balances'
import { parseBankBalance } from './notificationParser'

export interface BankMismatch {
  bank: number   // остаток по уведомлению банка
  app: number    // остаток карты в приложении на тот же момент
  diff: number   // bank − app
  at: number     // время уведомления
}

export function findBankMismatches(p: {
  rows: { created_at: string; source: string | null; raw: string | null }[] // новые сверху
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  transfers: Transfer[]
  balances: Record<string, number> // остатки сейчас (текущий месяц)
}): Record<string, BankMismatch> {
  const result: Record<string, BankMismatch> = {}
  const seenBank = new Set<string>()
  const now = new Date()
  for (const acc of p.accounts) {
    const key = (acc.bank || '').toLowerCase()
    if (!key || seenBank.has(key)) continue // как и в базе: на один банк — первая карта
    seenBank.add(key)

    let bank: number | null = null
    let at = 0
    for (const row of p.rows) {
      if (!(row.source || '').toLowerCase().includes(key)) continue
      const v = parseBankBalance(row.raw || '')
      if (v === null) continue
      bank = v
      at = Date.parse(row.created_at)
      break
    }
    const when = new Date(at)
    if (bank === null || when.getFullYear() !== now.getFullYear() || when.getMonth() !== now.getMonth()) continue

    // Что записано по карте уже ПОСЛЕ уведомления (минута запаса на саму операцию из этого уведомления)
    const later = computeAccountBalance({
      accountId: acc.id, accounts: p.accounts, categories: p.categories,
      transactions: p.transactions.filter(t => t.timestamp > at + 60000),
      transfers: p.transfers.filter(t => t.timestamp > at + 60000),
      year: now.getFullYear(), month: now.getMonth(), startBalance: 0,
    })
    const current = p.balances[acc.id] ?? 0
    const appThen = Math.round((current - later) * 100) / 100
    // Совпадает хотя бы один вариант — всё в порядке. Второй нужен, когда пропущенный расход
    // внесли вручную уже после уведомления: тогда сходится нынешний остаток.
    if (Math.abs(bank - appThen) < 1 || Math.abs(bank - current) < 1) continue
    result[acc.id] = { bank, app: appThen, diff: Math.round((bank - appThen) * 100) / 100, at }
  }
  return result
}
