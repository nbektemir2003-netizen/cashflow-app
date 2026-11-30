export type CategoryGroup = 'income' | 'mandatory' | 'current'

export interface Category {
  id: string
  name: string
  group: CategoryGroup
  icon: string
}

export type AnnualPlan = Record<string, number>

export interface Transaction {
  id: string
  categoryId: string
  amount: number
  timestamp: number
  note?: string
  accountId?: string
}

export interface Account {
  id: string
  name: string
  icon: string
  initialBalance: number
  // Слово из названия банка (kaspi, freedom…): оплаты из уведомлений и Wallet этого банка попадают на этот счёт
  bank?: string
  // Накопления: счёт не показывается в верхней полосе, а выводится в блоке «Накопления» вкладки «Месяц».
  // Если не задано — накопления это счёт-депозит (id 'deposit').
  savings?: boolean
  // Месяц ('YYYY-M'), с которого счёт существует и в котором задан initialBalance (для добавленных карт).
  // Для старых счетов не задан: остаток отсчитывается с января текущего года, как раньше.
  since?: string
}

export interface Transfer {
  id: string
  fromAccountId: string
  toAccountId: string
  amount: number
  timestamp: number
  note?: string
}

export interface RecurringPayment {
  id: string
  categoryId: string
  accountId: string
  amount: number
  note?: string
  dayOfMonth: number
  active: boolean
}

export interface AppNotification {
  id: string
  message: string
  categoryName: string
}
