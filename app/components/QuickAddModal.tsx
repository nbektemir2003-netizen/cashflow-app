'use client'

import { useState } from 'react'
import { Account, Category, Transaction } from '../lib/types'
import { CURRENCY, UNSORTED_CATEGORY_ID, UNSORTED_INCOME_CATEGORY_ID } from '../lib/data'
import { sanitizeAmountInput, parseAmount, displayAmountInput } from '../lib/amount'
import { IconTile, EmojiGlyph } from './Icon'

interface Props {
  categories: Category[]
  accounts: Account[]
  transactions: Transaction[] // чтобы частые категории стояли первыми
  onSave: (d: { categoryId: string; amount: number; note?: string; accountId?: string }) => void
  onClose: () => void
}

// Быстрый ввод по кнопке «＋»: сумма → категория → «Добавить».
export default function QuickAddModal({ categories, accounts, transactions, onSave, onClose }: Props) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [value, setValue] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const used: Record<string, number> = {}
  for (const t of transactions) used[t.categoryId] = (used[t.categoryId] || 0) + 1
  const list = categories
    .filter(c => (kind === 'income' ? c.group === 'income' : c.group !== 'income'))
    .filter(c => c.id !== UNSORTED_CATEGORY_ID && c.id !== UNSORTED_INCOME_CATEGORY_ID)
    .sort((a, b) => (used[b.id] || 0) - (used[a.id] || 0))

  const save = () => {
    const amount = parseAmount(value)
    if (isNaN(amount) || amount <= 0) { setError('Введите сумму'); return }
    if (!categoryId) { setError('Выберите категорию'); return }
    onSave({ categoryId, amount, note: note.trim() || undefined, accountId: accountId || undefined })
  }

  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-end justify-center" onClick={onClose}>
      <div className="bg-gray-100 dark:bg-gray-900 rounded-t-2xl w-full max-w-md border-t border-gray-300 dark:border-gray-700 max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="p-4 pb-2 overflow-y-auto">
          <div className="flex items-center gap-2 mb-3">
            <div className="flex-1 grid grid-cols-2 gap-1 bg-gray-300 dark:bg-gray-800 rounded-xl p-1">
              {([['expense', 'Расход'], ['income', 'Доход']] as const).map(([k, label]) => (
                <button key={k} onClick={() => { setKind(k); setCategoryId(''); setError('') }}
                  className={`py-1.5 rounded-lg text-sm font-semibold ${kind === k ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'}`}>{label}</button>
              ))}
            </div>
            <button onClick={onClose} aria-label="Закрыть" className="text-gray-500 w-9 h-9 flex items-center justify-center rounded-full hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
          </div>

          <div className="relative mb-3">
            <input inputMode="decimal" autoFocus placeholder="0" value={displayAmountInput(value)}
              onChange={e => { setValue(sanitizeAmountInput(e.target.value)); setError('') }}
              onKeyDown={e => e.key === 'Enter' && save()}
              className="w-full bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white text-3xl font-bold p-3 pr-12 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500" />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 text-xl">{CURRENCY}</span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 mb-3">
            {list.map(c => (
              <button key={c.id} onClick={() => { setCategoryId(c.id); setError('') }} aria-pressed={categoryId === c.id}
                className={`flex flex-col items-center gap-1 rounded-xl px-0 py-1.5 border-2 ${categoryId === c.id ? 'border-green-500 bg-green-900/20' : 'border-transparent'}`}>
                <IconTile emoji={c.icon} />
                <span className="text-[10px] leading-tight text-center text-gray-700 dark:text-gray-300 line-clamp-2 break-words hyphens-auto w-full">{c.name}</span>
              </button>
            ))}
          </div>

          <div className="flex gap-2 flex-wrap mb-3">
            {accounts.map(a => (
              <button key={a.id} onClick={() => setAccountId(a.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-sm ${accountId === a.id ? 'border-blue-500 bg-blue-900/30 text-white' : 'border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-400'}`}>
                <EmojiGlyph emoji={a.icon} className="w-4 h-4" /><span>{a.name}</span>
              </button>
            ))}
          </div>

          <input value={note} onChange={e => setNote(e.target.value)} placeholder="Комментарий (необязательно)"
            className="w-full bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white text-sm p-3 rounded-xl focus:outline-none focus:ring-1 focus:ring-gray-500" />
        </div>

        <div className="p-4 pt-2">
          {error && <div className="text-red-400 text-sm mb-2">{error}</div>}
          <button onClick={save} className="w-full py-3 rounded-xl font-bold text-white bg-green-600 hover:bg-green-500">Добавить</button>
        </div>
      </div>
    </div>
  )
}
