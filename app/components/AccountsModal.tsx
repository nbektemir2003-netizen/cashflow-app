'use client'

import { EmojiGlyph, Glyph } from './Icon'
import { useState } from 'react'
import { Account } from '../lib/types'
import { fmt } from '../lib/data'
import { isSavings, accountStyle } from '../lib/accounts'
import type { BankMismatch } from '../lib/reconcile'
import { sanitizeAmountInput, parseAmount, displayAmountInput } from '../lib/amount'

export interface AccountFormData {
  name: string
  icon: string
  bank: string
  savings: boolean
  balance: number | null   // желаемый остаток; null — не менять
}

interface Props {
  accounts: Account[]
  balances: Record<string, number>
  flows: Record<string, { income: number; expense: number }>
  monthLabel: string
  mismatches: Record<string, BankMismatch>
  onHideMismatch: (accountId: string) => void
  opening: number // начальный остаток выбранного месяца
  onSetOpening: (amount: number) => void
  onTransfer: () => void
  onAdd: (data: AccountFormData) => void
  onUpdate: (id: string, data: AccountFormData) => void
  onDelete: (id: string) => string | null // возвращает текст причины, если удалить нельзя
  onClose: () => void
}

const ICONS = ['💳', '💵', '🏦', '🐖', '💰', '💎', '📱', '🏠', '🚗', '🛒']
const BANKS = ['kaspi', 'freedom', 'halyk', 'jusan', 'bcc']

export default function AccountsModal({ accounts, balances, flows, monthLabel, mismatches, onHideMismatch, opening, onSetOpening, onTransfer, onAdd, onUpdate, onDelete, onClose }: Props) {
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [error, setError] = useState('')
  const defaultId = accounts[0]?.id

  // начальный остаток месяца
  const [openingInput, setOpeningInput] = useState<string | null>(null) // null — не редактируется
  const saveOpening = () => {
    const n = parseFloat((openingInput ?? '').replace(/\s/g, '').replace(',', '.'))
    if (!isNaN(n)) onSetOpening(n)
    setOpeningInput(null)
  }

  // форма
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('💳')
  const [bank, setBank] = useState('')
  const [savings, setSavings] = useState(false)
  const [balance, setBalance] = useState('')

  const open = (id: string | 'new') => {
    setError('')
    if (id === 'new') {
      setName(''); setIcon('💳'); setBank(''); setSavings(false); setBalance('')
    } else {
      const a = accounts.find(x => x.id === id)!
      setName(a.name); setIcon(a.icon); setBank(a.bank || ''); setSavings(isSavings(a))
      setBalance(String(Math.round((balances[id] ?? 0) * 100) / 100))
    }
    setEditing(editing === id ? null : id)
  }

  const save = () => {
    if (!name.trim()) { setError('Введите название'); return }
    const parsed = balance.trim() === '' ? 0 : parseAmount(balance)
    if (isNaN(parsed)) { setError('Неверная сумма'); return }
    const data: AccountFormData = {
      name: name.trim().slice(0, 20), icon: icon.trim() || '💳', bank: bank.trim().toLowerCase(), savings,
      balance: editing === 'new' ? parsed : balance.trim() === '' ? null : parsed,
    }
    if (editing === 'new') onAdd(data)
    else if (editing) onUpdate(editing, data)
    setEditing(null)
  }

  const remove = (id: string) => {
    const reason = onDelete(id)
    if (reason) setError(reason)
  }

  const Form = () => (
    <div className="bg-gray-200 dark:bg-gray-800 rounded-2xl p-4 mt-2 space-y-3">
      <div>
        <div className="text-gray-600 dark:text-gray-400 text-xs mb-1.5">Название</div>
        <input value={name} maxLength={20} onChange={e => setName(e.target.value)} placeholder="Например, Freedom"
          className="w-full bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-white p-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500" />
      </div>
      <div>
        <div className="text-gray-600 dark:text-gray-400 text-xs mb-1.5">Значок</div>
        <div className="flex flex-wrap gap-1.5">
          {ICONS.map(i => (
            <button key={i} onClick={() => setIcon(i)} className={`w-9 h-9 rounded-lg border text-lg flex items-center justify-center ${icon === i ? 'border-green-500 bg-green-900/30' : 'border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-gray-900'}`}><EmojiGlyph emoji={i} /></button>
          ))}
        </div>
      </div>
      <div>
        <div className="text-gray-600 dark:text-gray-400 text-xs mb-1.5">Банк (чтобы оплаты сами попадали на эту карту)</div>
        <input value={bank} onChange={e => setBank(e.target.value)} placeholder="kaspi, freedom… или пусто"
          className="w-full bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-white p-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 text-sm" />
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {BANKS.map(b => (
            <button key={b} onClick={() => setBank(b)} className={`px-2 py-1 rounded-lg text-xs border ${bank === b ? 'border-green-500 text-green-400' : 'border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-400'}`}>{b}</button>
          ))}
        </div>
        <div className="text-gray-500 text-xs mt-1.5 leading-relaxed">Слово из названия банка или карты, как в уведомлении/Wallet (например, kaspi или freedom).</div>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
        <input type="checkbox" checked={savings} onChange={e => setSavings(e.target.checked)} className="mt-1" />
        <span>Накопления: не показывать вверху, только здесь (в общий итог входит)</span>
      </label>
      <div>
        <div className="text-gray-600 dark:text-gray-400 text-xs mb-1.5">{editing === 'new' ? 'Остаток сейчас' : `Остаток (${monthLabel})`}, ₸</div>
        <input inputMode="decimal" value={displayAmountInput(balance)} onChange={e => setBalance(sanitizeAmountInput(e.target.value))} placeholder="0"
          onFocus={e => e.target.select()}
          className="w-full bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-white text-lg font-bold p-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500" />
        {(() => {
          // Заранее показываем, что изменится: остальные счета не трогаются, меняется только итог
          const target = balance.trim() === '' ? (editing === 'new' ? 0 : NaN) : parseAmount(balance)
          if (isNaN(target)) return null
          const delta = Math.round((target - (editing === 'new' ? 0 : (balances[editing as string] ?? 0))) * 100) / 100
          return (
            <div className={`text-xs mt-1.5 leading-relaxed ${delta === 0 ? 'text-gray-500' : 'text-yellow-500'}`}>
              {delta === 0
                ? 'Итог по всем счетам не изменится.'
                : `Итог по всем счетам ${delta > 0 ? 'вырастет' : 'уменьшится'} на ${fmt(Math.abs(delta))}. Остальные счета не меняются.`}
            </div>
          )
        })()}
      </div>
      {error && <div className="text-red-400 text-xs">{error}</div>}
      <div className="flex gap-2">
        <button onClick={() => { setEditing(null); setError('') }} className="flex-1 py-2.5 rounded-xl bg-gray-300 dark:bg-gray-700 text-gray-800 dark:text-gray-200 text-sm">Отмена</button>
        <button onClick={save} className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-sm">Сохранить</button>
      </div>
    </div>
  )

  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-end justify-center" onClick={onClose}>
      <div className="bg-gray-100 dark:bg-gray-900 rounded-t-2xl w-full max-w-md border-t border-gray-300 dark:border-gray-700 max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <div className="text-gray-900 dark:text-white font-bold text-base">Счета и остатки</div>
            <div className="text-gray-500 text-xs mt-0.5">{monthLabel} · нажмите на карту, чтобы изменить</div>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-900 dark:hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
        </div>

        <div className="px-5 pb-6 space-y-3">
          {/* Начальный остаток месяца и перевод между счетами */}
          <div className="flex items-stretch gap-2">
            <div className="flex-1 min-w-0 bg-gray-200 dark:bg-gray-800 rounded-xl p-3 border border-gray-300 dark:border-gray-700/50">
              <div className="text-gray-600 dark:text-gray-400 text-xs mb-1">Начальный остаток</div>
              {openingInput !== null ? (
                <div className="flex items-center gap-2">
                  <input type="number" value={openingInput} onChange={e => setOpeningInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveOpening()}
                    className="flex-1 bg-gray-300 dark:bg-gray-700 text-gray-900 dark:text-white text-sm p-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 w-0" autoFocus />
                  <button onClick={saveOpening} className="text-green-400 text-sm font-medium px-2">✓</button>
                </div>
              ) : (
                <button onClick={() => setOpeningInput(String(opening))} className="text-gray-900 dark:text-white font-bold text-sm text-left w-full">
                  {fmt(opening)}<span className="text-gray-400 dark:text-gray-600 text-xs ml-1"><Glyph name="edit" className="w-3.5 h-3.5 inline-block" /></span>
                </button>
              )}
              <div className="text-gray-400 dark:text-gray-600 text-xs mt-0.5">перенос с пред. месяца</div>
            </div>
            <button onClick={onTransfer}
              className="text-xs text-blue-400 hover:text-blue-300 bg-blue-900/20 hover:bg-blue-900/40 px-3 rounded-xl border border-blue-800/30 flex flex-col items-center justify-center gap-0.5">
              <span className="text-base">↔</span>
              <span>Перевод</span>
            </button>
          </div>

          {error && editing === null && <div className="text-red-400 text-xs leading-relaxed">{error}</div>}

          {accounts.map(a => {
            const st = accountStyle(a)
            const f = flows[a.id] || { income: 0, expense: 0 }
            const bal = balances[a.id] ?? 0
            return (
              <div key={a.id}>
                <div onClick={() => open(a.id)} className={`rounded-2xl p-4 text-white bg-gradient-to-br ${st.card} shadow-lg cursor-pointer`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center text-xl flex-shrink-0"><EmojiGlyph emoji={a.icon} className="w-6 h-6" /></div>
                      <div className="min-w-0">
                        <div className="font-bold text-lg leading-tight truncate">{a.name}</div>
                        <div className="text-white/70 text-[11px] mt-0.5 truncate">
                          {a.id === defaultId ? 'основная · ' : ''}{isSavings(a) ? 'накопления · ' : ''}{a.bank ? a.bank : 'без банка'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-white/70 text-[10px] tracking-wide">БАЛАНС</div>
                      <div className="font-bold text-xl whitespace-nowrap">{fmt(bal)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/20 mt-3 pt-2 text-sm">
                    <div><span className="text-white/70 text-xs">Доходы ↙ </span><b>{fmt(f.income)}</b></div>
                    <div><span className="text-white/70 text-xs">Расходы ↗ </span><b>{fmt(f.expense)}</b></div>
                  </div>
                </div>
                {mismatches[a.id] && (
                  <div className="mt-2 rounded-xl border border-yellow-800/30 bg-yellow-900/20 p-3 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                    <Glyph name="alert" className="w-4 h-4 inline-block align-[-3px] mr-1" /><b>Не сходится с банком на {fmt(Math.abs(mismatches[a.id].diff))}.</b> По уведомлению от {new Date(mismatches[a.id].at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} в банке {fmt(mismatches[a.id].bank)}, в Финике было {fmt(mismatches[a.id].app)}.
                    {mismatches[a.id].diff < 0 ? ' Возможно, не записался расход.' : ' Возможно, не записалось поступление.'} Остаток сам не меняется.
                    <button onClick={() => onHideMismatch(a.id)} className="mt-2 w-full py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-semibold">✕ Убрать предупреждение</button>
                  </div>
                )}
                {editing === a.id && (
                  <>
                    {Form()}
                    {a.id !== defaultId && (
                      <button onClick={() => remove(a.id)} className="w-full mt-2 py-2 rounded-xl border border-red-900/50 text-red-500 hover:text-red-400 text-xs"><Glyph name="trash" className="w-4 h-4 inline-block align-[-3px] mr-1" />Удалить счёт</button>
                    )}
                  </>
                )}
              </div>
            )
          })}

          {editing === 'new' ? Form() : (
            <button onClick={() => open('new')} className="w-full py-3 rounded-2xl border-2 border-dashed border-gray-400 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:border-green-500 hover:text-green-500 font-medium text-sm">
              ＋ Добавить карту или счёт
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
