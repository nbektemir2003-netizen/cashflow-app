'use client'

import { useState } from 'react'
import { MONTHS_RU, fmt, UNSORTED_CATEGORY_ID, UNSORTED_INCOME_CATEGORY_ID } from '../lib/data'
import { AnnualPlan, Transaction, Category, Account, RecurringPayment } from '../lib/types'
import AmountModal from './AmountModal'
import EditTransactionModal from './EditTransactionModal'
import RecurringPanel from './RecurringPanel'

interface Props {
  year: number
  month: number
  annualPlan: AnnualPlan
  transactions: Transaction[]
  categories: Category[]
  accounts: Account[]
  recurring: RecurringPayment[]
  onAddTransaction: (t: Transaction) => void
  onDeleteTransaction: (id: string) => void
  onEditTransaction: (t: Transaction) => void
  onSaveRecurring: (r: RecurringPayment[]) => void
  onTransfer: () => void
  onPrevMonth: () => void
  onNextMonth: () => void
}

interface AddModalState {
  categoryId: string
  categoryName: string
  categoryIcon: string
  type: 'add' | 'subtract'
}

export default function FactView({
  year, month, annualPlan, transactions, categories,
  accounts, recurring,
  onAddTransaction, onDeleteTransaction, onEditTransaction,
  onSaveRecurring, onTransfer,
  onPrevMonth, onNextMonth,
}: Props) {
  const [addModal, setAddModal] = useState<AddModalState | null>(null)
  const [editModal, setEditModal] = useState<Transaction | null>(null)
  const [txList, setTxList] = useState<string | null>(null)
  const [view, setView] = useState<'expense' | 'income'>('expense')
  const [showRecurring, setShowRecurring] = useState(false)

  const incomeCategories = categories.filter(c => c.group === 'income')
  const mandatoryCategories = categories.filter(c => c.group === 'mandatory')
  const currentCategories = categories.filter(c => c.group === 'current')

  const monthTx = transactions.filter(t => {
    const d = new Date(t.timestamp)
    return d.getFullYear() === year && d.getMonth() === month
  })

  const getActual = (categoryId: string) =>
    monthTx.filter(t => t.categoryId === categoryId).reduce((sum, t) => sum + t.amount, 0)

  const getCategoryTx = (categoryId: string) =>
    monthTx.filter(t => t.categoryId === categoryId).sort((a, b) => b.timestamp - a.timestamp)

  const totalIncomeActual = incomeCategories.reduce((s, c) => s + getActual(c.id), 0)
  const totalMandatoryActual = mandatoryCategories.reduce((s, c) => s + getActual(c.id), 0)
  const totalCurrentActual = currentCategories.reduce((s, c) => s + getActual(c.id), 0)
  const totalExpenseActual = totalMandatoryActual + totalCurrentActual

  const totalIncomePlanned = incomeCategories.reduce((s, c) => s + (annualPlan[c.id] || 0), 0)
  const totalMandatoryPlanned = mandatoryCategories.reduce((s, c) => s + (annualPlan[c.id] || 0), 0)
  const totalCurrentPlanned = currentCategories.reduce((s, c) => s + (annualPlan[c.id] || 0), 0)
  const totalExpensePlanned = totalMandatoryPlanned + totalCurrentPlanned

  // Точные суммы по категориям, где план нарушен — без взаимозачёта. Раньше показывалась
  // разница итогов, и перевыполнение одних категорий скрывало недобор/перерасход других.
  // Доходы: сколько не добрали (факт ниже плана). Расходы: на сколько превысили план.
  // Категории без плана не считаем — как и в строках ниже, "превышение" есть только при заданном плане.
  const round2 = (n: number) => Math.round(n * 100) / 100
  const incomeShortfall = round2(incomeCategories.reduce((sum, c) => {
    const planned = annualPlan[c.id] || 0
    const actual = getActual(c.id)
    return planned > 0 && Math.round(actual) < Math.round(planned) ? sum + (planned - actual) : sum
  }, 0))
  const overspend = (cats: Category[]) => round2(cats.reduce((sum, c) => {
    const planned = annualPlan[c.id] || 0
    const actual = getActual(c.id)
    return planned > 0 && Math.round(actual) > Math.round(planned) ? sum + (actual - planned) : sum
  }, 0))
  const mandatoryOverspend = overspend(mandatoryCategories)
  const currentOverspend = overspend(currentCategories)
  // Сколько ещё можно потратить: только категории, где лимит не исчерпан (перерасход других не вычитается)
  const leftToSpend = round2([...mandatoryCategories, ...currentCategories].reduce((sum, c) => {
    const planned = annualPlan[c.id] || 0
    return planned > 0 ? sum + Math.max(planned - getActual(c.id), 0) : sum
  }, 0))

  const now = new Date()
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth()

  // Recurring payments pending this month (not yet added)
  const pendingRecurring = recurring.filter(r => {
    if (!r.active) return false
    const cat = categories.find(c => c.id === r.categoryId)
    if (!cat) return false
    return !monthTx.some(t => t.categoryId === r.categoryId && t.accountId === r.accountId)
  })

  const openAddModal = (cat: Category, type: 'add' | 'subtract') =>
    setAddModal({ categoryId: cat.id, categoryName: cat.name, categoryIcon: cat.icon, type })

  // Строим timestamp с выбранными в интерфейсе годом/месяцем, сохраняя текущие день/время
  // (чтобы запись попадала в выбранный месяц, а не в текущий календарный)
  const buildTimestampForSelectedMonth = () => {
    const now = new Date()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const day = Math.min(now.getDate(), daysInMonth)
    return new Date(year, month, day, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds()).getTime()
  }

  const handleAddConfirm = (amount: number, note?: string, accountId?: string) => {
    if (!addModal) return
    onAddTransaction({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      categoryId: addModal.categoryId,
      amount: addModal.type === 'subtract' ? -amount : amount,
      timestamp: buildTimestampForSelectedMonth(),
      note,
      accountId: accountId || undefined,
    })
    setAddModal(null)
  }

  const handleAddRecurring = (r: RecurringPayment) => {
    onAddTransaction({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      categoryId: r.categoryId,
      amount: r.amount,
      timestamp: buildTimestampForSelectedMonth(),
      note: r.note,
      accountId: r.accountId || undefined,
    })
  }

  return (
    <div>
      {/* Month navigation */}
      <div className="flex items-center justify-between mb-5">
        <button onClick={onPrevMonth} className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 flex items-center justify-center text-gray-900 dark:text-white text-lg transition-colors">←</button>
        <div className="text-center">
          <div className="text-xl font-bold text-gray-900 dark:text-white flex items-center justify-center gap-2">
            {MONTHS_RU[month]}
            {isCurrentMonth && <span className="text-xs text-green-400 bg-green-400/10 px-2 py-0.5 rounded-full font-normal">сейчас</span>}
          </div>
          <div className="text-gray-500 text-sm">{year}</div>
        </div>
        <button onClick={onNextMonth} className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 flex items-center justify-center text-gray-900 dark:text-white text-lg transition-colors">→</button>
      </div>

      {/* Pending recurring payments */}
      {pendingRecurring.length > 0 && (
        <div className="mb-4 bg-yellow-900/20 border border-yellow-800/30 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-yellow-400 text-xs font-bold">🔄 Повторяющиеся</span>
            <button onClick={() => setShowRecurring(true)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 text-xs px-2 py-0.5 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-700 transition-colors">⚙ Настроить</button>
          </div>
          <div className="space-y-1.5">
            {pendingRecurring.map(r => {
              const cat = categories.find(c => c.id === r.categoryId)
              const acc = accounts.find(a => a.id === r.accountId)
              if (!cat) return null
              return (
                <div key={r.id} className="flex items-center gap-2">
                  <span className="text-base">{cat.icon}</span>
                  <div className="flex-1 min-w-0">
                    <span className="text-gray-900 dark:text-white text-sm">{cat.name}</span>
                    {acc && <span className="text-gray-500 text-xs ml-1">· {acc.icon} {acc.name}</span>}
                  </div>
                  <span className="text-gray-600 dark:text-gray-400 text-xs">{fmt(r.amount)}</span>
                  <button onClick={() => handleAddRecurring(r)}
                    className="text-xs bg-yellow-700/50 hover:bg-yellow-600/60 text-yellow-200 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap">
                    + Добавить
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {recurring.length > 0 && pendingRecurring.length === 0 && (
        <div className="mb-4 flex justify-end">
          <button onClick={() => setShowRecurring(true)} className="text-gray-400 dark:text-gray-600 hover:text-gray-600 dark:hover:text-gray-400 text-xs flex items-center gap-1 transition-colors">
            🔄 Повторяющиеся платежи
          </button>
        </div>
      )}

      {/* Оплаты и поступления, пришедшие автоматически (Wallet / уведомления банка), — разнести по категориям */}
      <UnsortedInbox
        kind="expense"
        transactions={monthTx.filter(t => t.categoryId === UNSORTED_CATEGORY_ID).sort((a, b) => b.timestamp - a.timestamp)}
        categories={categories}
        onChange={onEditTransaction}
      />
      <UnsortedInbox
        kind="income"
        transactions={monthTx.filter(t => t.categoryId === UNSORTED_INCOME_CATEGORY_ID).sort((a, b) => b.timestamp - a.timestamp)}
        categories={categories}
        onChange={onEditTransaction}
      />

      {/* Перевод между счетами — частое действие, поэтому прямо на экране месяца */}
      {accounts.length > 1 && (
        <button onClick={onTransfer}
          className="w-full mb-3 py-2.5 rounded-xl text-sm font-semibold text-blue-400 bg-blue-900/20 border border-blue-800/30 hover:bg-blue-900/40 transition-colors">
          ↔ Перевод между счетами
        </button>
      )}

      {/* Переключатель: на экране что-то одно — расходы или доходы */}
      <div className="grid grid-cols-2 gap-1 bg-gray-300 dark:bg-gray-800 rounded-xl p-1 mb-3">
        {([['expense', 'Расходы'], ['income', 'Доходы']] as const).map(([key, label]) => (
          <button key={key} onClick={() => { setView(key); setTxList(null) }}
            className={`py-2 rounded-lg text-sm font-semibold transition-colors ${view === key ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'}`}>
            {label}
          </button>
        ))}
      </div>

      {view === 'expense' ? (
        <>
          <Summary
            label="Потрачено" actual={totalExpenseActual} planned={totalExpensePlanned}
            rows={[
              ...(totalExpensePlanned > 0 ? [{ label: 'Осталось потратить', value: fmt(leftToSpend), tone: 'good' as const }] : []),
              ...(mandatoryOverspend + currentOverspend > 0 ? [{ label: 'Всего перерасход', value: fmt(round2(mandatoryOverspend + currentOverspend)), tone: 'bad' as const }] : []),
            ]}
          />
          <CategorySection title="🔒 ОБЯЗАТЕЛЬНЫЕ" titleColor="text-orange-400" barColor="orange"
            total={totalMandatoryActual} totalPlanned={totalMandatoryPlanned} overspend={mandatoryOverspend}
            categories={mandatoryCategories} annualPlan={annualPlan} getActual={getActual} getCategoryTx={getCategoryTx}
            type="expense" txListOpen={txList} onToggleTxList={id => setTxList(txList === id ? null : id)}
            onAdd={cat => openAddModal(cat, 'add')} onSubtract={cat => openAddModal(cat, 'subtract')}
            onEditTx={tx => setEditModal(tx)} onDeleteTx={onDeleteTransaction}
          />
          <CategorySection title="🛒 ТЕКУЩИЕ" titleColor="text-red-400" barColor="red"
            total={totalCurrentActual} totalPlanned={totalCurrentPlanned} overspend={currentOverspend}
            categories={currentCategories} annualPlan={annualPlan} getActual={getActual} getCategoryTx={getCategoryTx}
            type="expense" txListOpen={txList} onToggleTxList={id => setTxList(txList === id ? null : id)}
            onAdd={cat => openAddModal(cat, 'add')} onSubtract={cat => openAddModal(cat, 'subtract')}
            onEditTx={tx => setEditModal(tx)} onDeleteTx={onDeleteTransaction}
          />
        </>
      ) : (
        <>
          <Summary
            label="Получено" actual={totalIncomeActual} planned={totalIncomePlanned}
            rows={incomeShortfall > 0 ? [{ label: 'Не хватает', value: fmt(incomeShortfall), tone: 'bad' as const }] : []}
          />
          <CategorySection title="💰 ДОХОДЫ" titleColor="text-green-400" barColor="green"
            total={totalIncomeActual} totalPlanned={totalIncomePlanned} overspend={0}
            categories={incomeCategories} annualPlan={annualPlan} getActual={getActual} getCategoryTx={getCategoryTx}
            type="income" txListOpen={txList} onToggleTxList={id => setTxList(txList === id ? null : id)}
            onAdd={cat => openAddModal(cat, 'add')} onSubtract={cat => openAddModal(cat, 'subtract')}
            onEditTx={tx => setEditModal(tx)} onDeleteTx={onDeleteTransaction}
          />
        </>
      )}

      {/* Recurring manage link (if no pending) */}
      {recurring.length === 0 && (
        <div className="text-center mt-2 mb-4">
          <button onClick={() => setShowRecurring(true)} className="text-gray-400 dark:text-gray-600 hover:text-gray-600 dark:hover:text-gray-400 text-xs transition-colors">
            + Настроить повторяющиеся платежи
          </button>
        </div>
      )}

      {addModal && (
        <AmountModal
          categoryName={addModal.categoryName}
          categoryIcon={addModal.categoryIcon}
          type={addModal.type}
          accounts={accounts}
          onConfirm={handleAddConfirm}
          onClose={() => setAddModal(null)}
        />
      )}

      {editModal && (
        <EditTransactionModal
          transaction={editModal}
          categories={categories}
          accounts={accounts}
          onSave={tx => { onEditTransaction(tx); setEditModal(null) }}
          onDelete={id => { onDeleteTransaction(id); setEditModal(null) }}
          onClose={() => setEditModal(null)}
        />
      )}

      {showRecurring && (
        <RecurringPanel
          recurring={recurring}
          accounts={accounts}
          categories={categories}
          onSave={r => { onSaveRecurring(r); setShowRecurring(false) }}
          onClose={() => setShowRecurring(false)}
        />
      )}
    </div>
  )
}

function UnsortedInbox({ kind, transactions, categories, onChange }: {
  kind: 'expense' | 'income'
  transactions: Transaction[]
  categories: Category[]
  onChange: (tx: Transaction) => void
}) {
  if (transactions.length === 0) return null
  const isIncome = kind === 'income'
  const groups: { title: string; cats: Category[] }[] = isIncome
    ? [{ title: '💰 Доходы', cats: categories.filter(c => c.group === 'income' && c.id !== UNSORTED_INCOME_CATEGORY_ID) }]
    : [
        { title: '🔒 Обязательные', cats: categories.filter(c => c.group === 'mandatory') },
        { title: '🛒 Текущие', cats: categories.filter(c => c.group === 'current' && c.id !== UNSORTED_CATEGORY_ID) },
      ]
  return (
    <div className={`mb-4 rounded-xl p-3 border ${isIncome ? 'bg-green-900/15 border-green-800/30' : 'bg-blue-900/15 border-blue-800/30'}`}>
      <div className={`${isIncome ? 'text-green-400' : 'text-blue-400'} text-xs font-bold mb-1`}>
        📥 {isIncome ? 'Неразобранные поступления' : 'Неразобранные оплаты'} ({transactions.length})
      </div>
      <div className="text-gray-500 text-xs mb-2">Пришли автоматически — выберите категорию{isIncome ? ' дохода' : ''}: {isIncome ? 'отправитель' : 'магазин'} запомнится</div>
      <div className={`divide-y ${isIncome ? 'divide-green-800/20' : 'divide-blue-800/20'}`}>
        {transactions.map(tx => {
          const d = new Date(tx.timestamp)
          return (
            <div key={tx.id} className="py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-gray-900 dark:text-white text-sm truncate">{tx.note || 'Без названия'}</span>
                <span className={`text-sm font-bold whitespace-nowrap ${isIncome ? 'text-green-400' : 'text-gray-900 dark:text-white'}`}>{isIncome ? '+' : ''}{fmt(tx.amount)}</span>
              </div>
              <div className="text-gray-500 text-xs mb-1.5">
                {d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}, {d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <select
                value=""
                onChange={e => { if (e.target.value) onChange({ ...tx, categoryId: e.target.value }) }}
                className="w-full bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white text-sm p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">Выбрать категорию…</option>
                {groups.map(g => g.cats.length > 0 && (
                  <optgroup key={g.title} label={g.title}>
                    {g.cats.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Сводка по выбранной половине: сколько из плана, остаток и перерасход/недобор
function Summary({ label, actual, planned, rows }: {
  label: string; actual: number; planned: number
  rows: { label: string; value: string; tone: 'good' | 'bad' }[]
}) {
  return (
    <div className="bg-gray-200 dark:bg-gray-800 rounded-xl p-3 mb-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-gray-600 dark:text-gray-400 text-xs">{label}</span>
        <span className="text-gray-900 dark:text-white font-bold text-base whitespace-nowrap">{fmt(actual)}</span>
      </div>
      {planned > 0 && <div className="text-gray-500 text-xs text-right">из {fmt(planned)}</div>}
      {rows.map(r => (
        <div key={r.label} className="flex items-baseline justify-between gap-2 border-t border-gray-300 dark:border-gray-700 mt-1.5 pt-1.5">
          <span className="text-gray-700 dark:text-gray-300 text-sm">{r.label}</span>
          <span className={`text-sm font-bold whitespace-nowrap ${r.tone === 'good' ? 'text-green-400' : 'text-red-400'}`}>{r.value}</span>
        </div>
      ))}
    </div>
  )
}

// Компактный список категорий. Нажатие на строку открывает «Добавить / Вычесть» и операции.
function CategorySection({
  title, titleColor, barColor, total, totalPlanned, overspend, categories, annualPlan, getActual, getCategoryTx,
  type, txListOpen, onToggleTxList, onAdd, onSubtract, onEditTx, onDeleteTx,
}: {
  title: string; titleColor: string; barColor: 'green' | 'orange' | 'red'
  total: number; totalPlanned: number; overspend: number
  categories: Category[]; annualPlan: AnnualPlan
  getActual: (id: string) => number; getCategoryTx: (id: string) => Transaction[]
  type: 'income' | 'expense'; txListOpen: string | null
  onToggleTxList: (id: string) => void
  onAdd: (cat: Category) => void; onSubtract: (cat: Category) => void
  onEditTx: (tx: Transaction) => void; onDeleteTx: (id: string) => void
}) {
  const planned = categories.filter(cat => (annualPlan[cat.id] || 0) > 0 || getActual(cat.id) !== 0)
  // Если в разделе вообще нет запланированных/фактических категорий (например, план ещё не задан),
  // показываем все — иначе будет некуда добавить самую первую операцию.
  const visible = planned.length > 0 ? planned : categories
  const bar = barColor === 'green' ? 'bg-green-500' : barColor === 'orange' ? 'bg-orange-500' : 'bg-red-500'
  return (
    <div className="mb-4">
      <div className="flex items-baseline justify-between gap-2 mb-1.5 px-1">
        <span className={`${titleColor} text-xs font-bold`}>{title}</span>
        <span className="text-gray-500 text-xs whitespace-nowrap">{fmt(total)}{totalPlanned > 0 ? ` из ${fmt(totalPlanned)}` : ''}</span>
      </div>
      {overspend > 0 && <div className="text-red-400 text-xs text-right px-1 mb-1.5">перерасход {fmt(overspend)}</div>}
      <div className="bg-gray-200 dark:bg-gray-800 rounded-xl overflow-hidden divide-y divide-gray-300 dark:divide-gray-700/60">
        {visible.map(cat => {
          const plan = annualPlan[cat.id] || 0
          const actual = getActual(cat.id)
          const txs = getCategoryTx(cat.id)
          const pct = plan > 0 ? Math.max(0, Math.min((actual / plan) * 100, 100)) : actual > 0 ? 100 : 0
          const isOver = type === 'expense' && plan > 0 && Math.round(actual) > Math.round(plan)
          const isOpen = txListOpen === cat.id
          // Остаток по плану: у расходов — сколько ещё можно потратить, у доходов — сколько получено сверх плана
          // (с минусом — перерасход или недополучено)
          const left = Math.round((type === 'income' ? actual - plan : plan - actual) * 100) / 100
          return (
            <div key={cat.id}>
              <button onClick={() => onToggleTxList(cat.id)} aria-expanded={isOpen} className="w-full text-left px-3 py-2">
                <div className="flex items-center gap-3">
                  <span className="text-lg flex-shrink-0">{cat.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-gray-900 dark:text-white text-sm font-medium truncate">{cat.name}</div>
                    <div className="text-xs text-gray-500 whitespace-nowrap">
                      факт: <span className={type === 'income' ? 'text-green-400' : isOver ? 'text-red-400' : 'text-gray-700 dark:text-gray-300'}>{fmt(actual)}</span>
                      {txs.length > 0 && <span className="ml-1.5">· {txs.length} {isOpen ? '▲' : '▼'}</span>}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    {plan > 0 && (
                      <div className={`text-sm font-semibold whitespace-nowrap ${left >= 0 ? 'text-green-400' : 'text-red-400'}`}>{left >= 0 ? '+' : ''}{fmt(left)}</div>
                    )}
                    <div className="text-xs text-gray-500 whitespace-nowrap">{plan > 0 ? `план: ${fmt(plan)}` : 'план не задан'}</div>
                  </div>
                </div>
                {(plan > 0 || actual !== 0) && (
                  <div className="mt-1.5 w-full bg-gray-300 dark:bg-gray-700 rounded-full h-1">
                    <div className={`h-1 rounded-full transition-all duration-300 ${isOver ? 'bg-red-500' : bar}`} style={{ width: `${pct}%` }} />
                  </div>
                )}
              </button>

              {isOpen && (
                <div className="bg-gray-100 dark:bg-gray-900/60">
                  <div className="grid grid-cols-2 gap-2 p-3">
                    <button onClick={() => onSubtract(cat)} className="py-2.5 rounded-xl bg-gray-300 dark:bg-gray-700 text-gray-800 dark:text-gray-200 text-sm font-medium">− Вычесть</button>
                    <button onClick={() => onAdd(cat)} className="py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white text-sm font-bold">＋ Добавить</button>
                  </div>
                  {txs.map(tx => {
                    const d = new Date(tx.timestamp)
                    const timeStr = d.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                    return (
                      <div key={tx.id} className="flex items-center gap-3 px-3 py-2.5 border-t border-gray-300 dark:border-gray-700/40">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-semibold ${type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
                              {tx.amount > 0 ? '+' : '−'}{fmt(Math.abs(tx.amount))}
                            </span>
                            {tx.note && <span className="text-gray-500 text-xs truncate">{tx.note}</span>}
                          </div>
                          <div className="text-gray-400 dark:text-gray-600 text-xs">{timeStr}</div>
                        </div>
                        <button onClick={() => onEditTx(tx)}
                          className="w-8 h-8 rounded-lg bg-gray-300 dark:bg-gray-700 hover:bg-blue-800/50 text-gray-500 hover:text-blue-300 flex items-center justify-center text-sm transition-colors">✏</button>
                        <button onClick={() => onDeleteTx(tx.id)}
                          className="w-8 h-8 rounded-lg bg-gray-300 dark:bg-gray-700 hover:bg-red-900/50 text-gray-400 dark:text-gray-600 hover:text-red-400 flex items-center justify-center text-sm transition-colors">×</button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
