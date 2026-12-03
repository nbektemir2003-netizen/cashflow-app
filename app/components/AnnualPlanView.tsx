'use client'

import { IconTile, Glyph, EmojiGlyph } from './Icon'
import { useState, useEffect, useRef } from 'react'
import { fmt, CURRENCY, MONTHS_RU_SHORT, MONTHS_RU, DEPOSIT_TOPUP_CATEGORY_ID, UNSORTED_CATEGORY_ID, UNSORTED_INCOME_CATEGORY_ID } from '../lib/data'
import { AnnualPlan, Category, CategoryGroup } from '../lib/types'
import { MonthlyPlans, MonthPlan, monthKey } from '../lib/storage'
import CategoryModal from './CategoryModal'

interface Props {
  monthlyPlans: MonthlyPlans
  transactions: any[]
  currentYear: number
  currentMonth: number
  categories: Category[]
  // Автоматический начальный остаток плана (без ручной правки этого месяца)
  getAutoOpening: (year: number, month: number) => number | null
  onChange: (plans: MonthlyPlans) => void
  onCategoriesChange: (cats: Category[]) => void
}

type EditCatModal = { cat?: Category; group: CategoryGroup } | null

export default function AnnualPlanView({
  monthlyPlans, transactions, currentYear, currentMonth, categories, getAutoOpening, onChange, onCategoriesChange,
}: Props) {
  const [selYear, setSelYear] = useState(currentYear)
  const [selMonth, setSelMonth] = useState(currentMonth)

  const selKey = monthKey(selYear, selMonth)
  const [localAmounts, setLocalAmounts] = useState<Record<string, number>>(monthlyPlans[selKey]?.amounts || {})
  const [localNotes, setLocalNotes] = useState<Record<string, string>>(monthlyPlans[selKey]?.notes || {})
  // Ручной начальный остаток ЭТОГО плана. Живёт только в плане и не трогает фактические остатки во вкладке "Месяц".
  const [localOpening, setLocalOpening] = useState<number | undefined>(monthlyPlans[selKey]?.opening)
  const [saved, setSaved] = useState(false)
  const [editCatModal, setEditCatModal] = useState<EditCatModal>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [expandedNote, setExpandedNote] = useState<string | null>(null)

  // Несохранённые правки: пишем в хранилище автоматически (через паузу после ввода,
  // при смене месяца/года и при уходе со вкладки), иначе ввод терялся без нажатия "Сохранить".
  const dirty = useRef(false)
  const latest = useRef({ localAmounts, localNotes, localOpening, selKey, monthlyPlans, onChange })
  latest.current = { localAmounts, localNotes, localOpening, selKey, monthlyPlans, onChange }

  const persist = () => {
    if (!dirty.current) return
    dirty.current = false
    const cur = latest.current
    const monthPlan: MonthPlan = { amounts: cur.localAmounts, notes: cur.localNotes }
    if (cur.localOpening !== undefined) monthPlan.opening = cur.localOpening
    cur.onChange({ ...cur.monthlyPlans, [cur.selKey]: monthPlan })
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  // Смена месяца/года: сначала сохраняем правки текущего месяца
  const switchMonth = (m: number) => { persist(); setSelMonth(m) }
  const switchYear = (delta: number) => { persist(); setSelYear(y => y + delta) }

  useEffect(() => {
    setLocalAmounts(monthlyPlans[selKey]?.amounts || {})
    setLocalNotes(monthlyPlans[selKey]?.notes || {})
    setLocalOpening(monthlyPlans[selKey]?.opening)
    setSaved(false)
    setExpandedNote(null)
  }, [selKey])

  // Плановые данные пришли/изменились снаружи (например, загрузка из облака) —
  // подтягиваем, но не затираем то, что пользователь ещё вводит
  useEffect(() => {
    if (dirty.current) return
    setLocalAmounts(monthlyPlans[selKey]?.amounts || {})
    setLocalNotes(monthlyPlans[selKey]?.notes || {})
    setLocalOpening(monthlyPlans[selKey]?.opening)
  }, [monthlyPlans])

  useEffect(() => {
    if (!dirty.current) return
    const t = setTimeout(persist, 700)
    return () => clearTimeout(t)
  }, [localAmounts, localNotes, localOpening])

  useEffect(() => () => persist(), [])

  const incomeCategories = categories.filter(c => c.group === 'income' && c.id !== UNSORTED_INCOME_CATEGORY_ID)
  const mandatoryCategories = categories.filter(c => c.group === 'mandatory')
  // «Неразобранные» (автоприём из Wallet) планировать бессмысленно — в плане не показываем
  const currentCategories = categories.filter(c => c.group === 'current' && c.id !== UNSORTED_CATEGORY_ID)

  const handleAmountChange = (categoryId: string, value: string) => {
    const num = parseFloat(value.replace(/\s/g, '').replace(',', '.'))
    setLocalAmounts(prev => ({ ...prev, [categoryId]: isNaN(num) || num < 0 ? 0 : num }))
    dirty.current = true
    setSaved(false)
  }

  const handleNoteChange = (categoryId: string, value: string) => {
    setLocalNotes(prev => ({ ...prev, [categoryId]: value }))
    dirty.current = true
    setSaved(false)
  }

  const handleSave = () => {
    dirty.current = true
    persist()
  }

  const handleCopyFromPrevious = () => {
    const prevM = selMonth === 0 ? 11 : selMonth - 1
    const prevY = selMonth === 0 ? selYear - 1 : selYear
    const prevKey = monthKey(prevY, prevM)
    const prev = monthlyPlans[prevKey]
    if (!prev || Object.keys(prev.amounts).length === 0) {
      alert(`В ${MONTHS_RU[prevM]} нет плана для копирования`)
      return
    }
    setLocalAmounts({ ...prev.amounts })
    setLocalNotes({ ...prev.notes })
    dirty.current = true
    setSaved(false)
  }

  const handleSaveCategory = (data: Omit<Category, 'id'> & { id?: string }) => {
    if (data.id) {
      onCategoriesChange(categories.map(c => c.id === data.id ? { ...c, ...data, id: c.id } : c))
    } else {
      const newCat: Category = { id: `custom_${Date.now()}`, name: data.name, icon: data.icon, group: data.group }
      onCategoriesChange([...categories, newCat])
    }
    setEditCatModal(null)
  }

  const handleDeleteCategory = (catId: string) => {
    onCategoriesChange(categories.filter(c => c.id !== catId))
    const newAmounts = { ...localAmounts }
    const newNotes = { ...localNotes }
    delete newAmounts[catId]
    delete newNotes[catId]
    setLocalAmounts(newAmounts)
    setLocalNotes(newNotes)
    dirty.current = true
    setDeleteConfirm(null)
  }

  const totalIncome = incomeCategories.reduce((s, c) => s + (localAmounts[c.id] || 0), 0)
  const totalMandatory = mandatoryCategories.reduce((s, c) => s + (localAmounts[c.id] || 0), 0)
  const totalCurrent = currentCategories.reduce((s, c) => s + (localAmounts[c.id] || 0), 0)
  const totalExpense = totalMandatory + totalCurrent
  const plannedSavings = totalIncome - totalExpense

  // Плановый конечный остаток = остаток на начало месяца + доходы − расходы.
  // Пополнение депозита не вычитаем: деньги остаются на счетах, просто переходят на "Депозит".
  const plannedDeposit = localAmounts[DEPOSIT_TOPUP_CATEGORY_ID] || 0
  const autoOpening = getAutoOpening(selYear, selMonth)
  const openingManual = localOpening !== undefined
  const plannedOpening = autoOpening === null ? null : (localOpening ?? autoOpening)
  const [openingDraft, setOpeningDraft] = useState<string | null>(null)
  const openingCancelled = useRef(false)
  const openingInputRef = useRef<HTMLInputElement>(null)
  // Старое значение выделяем при открытии поля, чтобы набор сразу его заменял
  useEffect(() => { if (openingDraft !== null) openingInputRef.current?.select() }, [openingDraft === null])

  const startEditOpening = () => {
    openingCancelled.current = false
    setOpeningDraft(plannedOpening === null ? '' : String(plannedOpening).replace('.', ','))
  }
  const setOpening = (value: number | undefined) => {
    setLocalOpening(value)
    dirty.current = true
    setSaved(false)
  }
  const commitOpening = () => {
    if (openingCancelled.current || openingDraft === null) return setOpeningDraft(null)
    const n = parseFloat(openingDraft.replace(/\s/g, '').replace(',', '.'))
    if (!isNaN(n) && !(n === plannedOpening && !openingManual)) setOpening(n)
    setOpeningDraft(null)
  }
  const cancelOpening = () => { openingCancelled.current = true; setOpeningDraft(null) }

  const plannedClosing = plannedOpening === null ? null : plannedOpening + totalIncome - (totalExpense - plannedDeposit)

  const nowYear = new Date().getFullYear()
  const nowMonth = new Date().getMonth()

  const monthHasPlan = (y: number, m: number) => {
    const k = monthKey(y, m)
    return monthlyPlans[k] && Object.values(monthlyPlans[k].amounts).some(v => v > 0)
  }

  return (
    <div>
      {/* Year selector */}
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => switchYear(-1)} className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-900 dark:text-white flex items-center justify-center">←</button>
        <span className="text-gray-900 dark:text-white font-bold">{selYear}</span>
        <button onClick={() => switchYear(1)} className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-900 dark:text-white flex items-center justify-center">→</button>
      </div>

      {/* Month pills */}
      <div className="grid grid-cols-4 gap-1.5 mb-4">
        {MONTHS_RU_SHORT.map((name, m) => {
          const isSelected = m === selMonth && selYear === selYear
          const hasPlan = monthHasPlan(selYear, m)
          const isCurrent = m === nowMonth && selYear === nowYear
          return (
            <button
              key={m}
              onClick={() => switchMonth(m)}
              className={`py-1.5 rounded-xl text-xs font-semibold transition-all ${
                isSelected
                  ? 'bg-green-500 text-white shadow-lg shadow-green-500/30'
                  : hasPlan
                  ? 'bg-green-900/60 text-green-300 hover:bg-green-800/70'
                  : isCurrent
                  ? 'bg-gray-300 dark:bg-gray-700 text-white ring-1 ring-green-500/50'
                  : 'bg-gray-200 dark:bg-gray-800 text-gray-500 hover:bg-gray-300 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {name}
            </button>
          )
        })}
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={handleCopyFromPrevious}
          className="flex-1 py-2.5 px-3 bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white text-xs rounded-xl transition-colors border border-gray-300 dark:border-gray-700 flex items-center justify-center gap-1.5"
        >
          <Glyph name="copy" className="w-4 h-4 inline-block align-[-3px] mr-1" />С предыдущего
        </button>
        <button
          onClick={handleSave}
          className={`flex-1 py-2.5 px-3 text-xs rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 ${
            saved ? 'bg-green-700 text-white cursor-default' : 'bg-green-600 hover:bg-green-500 text-white active:scale-95'
          }`}
        >
          {saved ? '✓ Сохранено!' : 'Сохранить'}
        </button>
      </div>

      {/* Selected month title */}
      <div className="flex items-center gap-2 mb-3">
        <span className="text-yellow-400 text-sm font-bold"><Glyph name="calendar" className="w-4 h-4 inline-block align-[-3px] mr-1" />{MONTHS_RU[selMonth]} {selYear}</span>
        {!monthHasPlan(selYear, selMonth) && <span className="text-gray-400 dark:text-gray-600 text-xs">— план не задан</span>}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-green-900/20 border border-green-800/40 rounded-xl p-2.5 text-center">
          <div className="text-green-400 text-xs mb-1">Доходы</div>
          <div className="text-gray-900 dark:text-white font-bold text-xs">{fmt(totalIncome)}</div>
        </div>
        <div className="bg-orange-900/20 border border-orange-800/40 rounded-xl p-2.5 text-center">
          <div className="text-orange-400 text-xs mb-1">Расходы</div>
          <div className="text-gray-900 dark:text-white font-bold text-xs">{fmt(totalExpense)}</div>
        </div>
        <div className={`rounded-xl p-2.5 text-center border ${plannedSavings >= 0 ? 'bg-blue-900/20 border-blue-800/40' : 'bg-red-900/20 border-red-800/40'}`}>
          <div className={`text-xs mb-1 ${plannedSavings >= 0 ? 'text-blue-400' : 'text-red-400'}`}>
            {plannedSavings >= 0 ? 'Остаток' : 'Дефицит'}
          </div>
          <div className="text-gray-900 dark:text-white font-bold text-xs">{fmt(Math.abs(plannedSavings))}</div>
        </div>
      </div>

      {plannedClosing !== null && plannedOpening !== null && (
        <div className={`rounded-xl p-3 mb-4 border ${plannedClosing >= 0 ? 'bg-green-900/20 border-green-800/40' : 'bg-red-900/20 border-red-800/40'}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="text-gray-600 dark:text-gray-400 text-xs">Конечный остаток (план)</div>
            <div className={`font-bold text-base ${plannedClosing >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {fmt(plannedClosing)}
            </div>
          </div>
          <div className="text-gray-500 text-xs mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span>На начало месяца (план)</span>
            {openingDraft !== null ? (
              <>
                <input
                  ref={openingInputRef} autoFocus type="text" inputMode="decimal" value={openingDraft}
                  onChange={e => setOpeningDraft(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') commitOpening(); if (e.key === 'Escape') cancelOpening() }}
                  onBlur={commitOpening}
                  className="w-32 bg-gray-300 dark:bg-gray-700 text-gray-900 dark:text-white text-right px-2 py-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 text-xs"
                />
                <button onMouseDown={e => { e.preventDefault(); cancelOpening() }} className="text-gray-500 hover:text-gray-300 px-1">✕</button>
              </>
            ) : (
              <button onClick={startEditOpening} title="Изменить начальный остаток плана вручную"
                className="text-gray-900 dark:text-white font-medium hover:text-green-400 transition-colors">
                {fmt(plannedOpening)} <Glyph name="edit" className="w-3.5 h-3.5 inline-block" />
              </button>
            )}
            {openingManual && openingDraft === null && (
              <>
                <span className="text-yellow-500">вручную</span>
                <button onClick={() => setOpening(undefined)} title="Вернуть автоматический расчёт"
                  className="text-blue-400 hover:text-blue-300">↺ авто</button>
              </>
            )}
          </div>
          <div className="text-gray-500 text-xs mt-0.5">
            + доходы {fmt(totalIncome)} − расходы {fmt(totalExpense - plannedDeposit)}
          </div>
          {plannedDeposit > 0 && (
            <div className="text-gray-500 text-xs mt-0.5">
              Депозит {fmt(plannedDeposit)} не вычитается — деньги остаются на счетах
            </div>
          )}
        </div>
      )}

      {/* Sections */}
      <PlanSection
        title="ДОХОДЫ" titleColor="text-green-400" lineColor="bg-green-900/40" accentColor="green"
        categories={incomeCategories} amounts={localAmounts} notes={localNotes} group="income"
        expandedNote={expandedNote} onToggleNote={id => setExpandedNote(expandedNote === id ? null : id)}
        onAmountChange={handleAmountChange} onNoteChange={handleNoteChange} onSave={handleSave}
        onEdit={cat => setEditCatModal({ cat, group: cat.group })}
        onDelete={id => setDeleteConfirm(id)} onAdd={() => setEditCatModal({ group: 'income' })}
      />
      <PlanSection
        title="ОБЯЗАТЕЛЬНЫЕ" titleColor="text-orange-400" lineColor="bg-orange-900/40" accentColor="orange"
        categories={mandatoryCategories} amounts={localAmounts} notes={localNotes} group="mandatory"
        expandedNote={expandedNote} onToggleNote={id => setExpandedNote(expandedNote === id ? null : id)}
        onAmountChange={handleAmountChange} onNoteChange={handleNoteChange} onSave={handleSave}
        onEdit={cat => setEditCatModal({ cat, group: cat.group })}
        onDelete={id => setDeleteConfirm(id)} onAdd={() => setEditCatModal({ group: 'mandatory' })}
      />
      <PlanSection
        title="ТЕКУЩИЕ" titleColor="text-red-400" lineColor="bg-red-900/40" accentColor="red"
        categories={currentCategories} amounts={localAmounts} notes={localNotes} group="current"
        expandedNote={expandedNote} onToggleNote={id => setExpandedNote(expandedNote === id ? null : id)}
        onAmountChange={handleAmountChange} onNoteChange={handleNoteChange} onSave={handleSave}
        onEdit={cat => setEditCatModal({ cat, group: cat.group })}
        onDelete={id => setDeleteConfirm(id)} onAdd={() => setEditCatModal({ group: 'current' })}
      />

      <p className="text-center text-gray-400 dark:text-gray-600 text-xs mt-1 mb-4">
        <Glyph name="edit" className="w-3.5 h-3.5 inline-block align-[-2px]" /> — редактировать категорию · <Glyph name="note" className="w-3.5 h-3.5 inline-block align-[-2px]" /> — добавить заметку
      </p>

      {/* Delete confirm */}
      {deleteConfirm && (() => {
        const cat = categories.find(c => c.id === deleteConfirm)
        return (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-xs bg-gray-100 dark:bg-gray-900 rounded-2xl border border-gray-300 dark:border-gray-700 p-5">
              <div className="text-gray-900 dark:text-white font-bold mb-2">Удалить категорию?</div>
              <div className="text-gray-600 dark:text-gray-400 text-sm mb-4"><EmojiGlyph emoji={cat?.icon ?? ''} className="w-4 h-4 inline-block align-[-3px] mr-1" />{cat?.name}</div>
              <div className="flex gap-2">
                <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm">Отмена</button>
                <button onClick={() => handleDeleteCategory(deleteConfirm)} className="flex-1 py-2.5 rounded-xl bg-red-700 hover:bg-red-600 text-white text-sm font-bold">Удалить</button>
              </div>
            </div>
          </div>
        )
      })()}

      {editCatModal && (
        <CategoryModal
          initial={editCatModal.cat}
          onSave={handleSaveCategory}
          onClose={() => setEditCatModal(null)}
        />
      )}
    </div>
  )
}

function PlanSection({
  title, titleColor, lineColor, accentColor,
  categories, amounts, notes, group,
  expandedNote, onToggleNote,
  onAmountChange, onNoteChange, onSave, onEdit, onDelete, onAdd,
}: {
  title: string; titleColor: string; lineColor: string; accentColor: 'green' | 'orange' | 'red'
  categories: Category[]; amounts: Record<string, number>; notes: Record<string, string>; group: CategoryGroup
  expandedNote: string | null; onToggleNote: (id: string) => void
  onAmountChange: (id: string, v: string) => void
  onNoteChange: (id: string, v: string) => void
  onSave: () => void
  onEdit: (cat: Category) => void; onDelete: (id: string) => void; onAdd: () => void
}) {
  const total = categories.reduce((s, c) => s + (amounts[c.id] || 0), 0)

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-2">
        <span className={`${titleColor} text-xs font-bold`}>{title}</span>
        <div className={`flex-1 h-px ${lineColor}`} />
        <span className="text-gray-500 text-xs">{fmt(total)}</span>
      </div>
      <div className="space-y-1.5">
        {categories.map(cat => {
          const hasNote = !!(notes[cat.id]?.trim())
          const isExpanded = expandedNote === cat.id
          return (
            <div key={cat.id} className="bg-gray-200 dark:bg-gray-800 rounded-xl overflow-hidden">
              {/* Название на своей строке — рядом с полем и кнопками на телефоне оно обрезалось */}
              <div className="px-3 pt-2 flex items-center gap-2">
                <IconTile emoji={cat.icon} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="text-gray-900 dark:text-white text-sm truncate">{cat.name}</div>
                  {hasNote && !isExpanded && (
                    <div className="text-gray-500 text-xs truncate">{notes[cat.id]}</div>
                  )}
                </div>
              </div>
              <div className="pl-[52px] pr-3 pt-1 pb-2 flex items-center justify-end gap-2">
                <PlanInput
                  value={amounts[cat.id] || 0}
                  accentColor={accentColor}
                  onChange={v => onAmountChange(cat.id, v)}
                  onSave={onSave}
                />
                <span className="text-gray-400 dark:text-gray-600 text-xs w-3">{CURRENCY}</span>
                <button
                  onClick={() => onToggleNote(cat.id)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm transition-colors flex-shrink-0 ${
                    isExpanded ? 'bg-yellow-700/50 text-yellow-300' : hasNote ? 'bg-yellow-900/30 text-yellow-500 hover:text-yellow-300' : 'bg-gray-300 dark:bg-gray-700 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
                  title="Заметка"
                >
                  <Glyph name="note" className="w-4 h-4" />
                </button>
                <button onClick={() => onEdit(cat)} className="w-7 h-7 rounded-lg bg-gray-300 dark:bg-gray-700 hover:bg-blue-800/50 text-gray-600 dark:text-gray-400 hover:text-blue-300 flex items-center justify-center text-sm transition-colors flex-shrink-0" title="Редактировать"><Glyph name="edit" className="w-4 h-4" /></button>
                <button onClick={() => onDelete(cat.id)} className="w-7 h-7 rounded-lg bg-gray-300 dark:bg-gray-700 hover:bg-red-900/50 text-gray-500 hover:text-red-400 flex items-center justify-center text-sm transition-colors flex-shrink-0" title="Удалить">×</button>
              </div>
              {isExpanded && (
                <div className="px-3 pb-2.5">
                  <input
                    type="text"
                    value={notes[cat.id] || ''}
                    onChange={e => onNoteChange(cat.id, e.target.value)}
                    placeholder="Добавьте заметку..."
                    autoFocus
                    className="w-full bg-gray-300 dark:bg-gray-700 text-gray-900 dark:text-white text-sm p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-yellow-500 placeholder-gray-400 dark:placeholder-gray-600"
                    onKeyDown={e => e.key === 'Enter' && onToggleNote(cat.id)}
                  />
                </div>
              )}
            </div>
          )
        })}
        <button
          onClick={onAdd}
          className={`w-full py-1.5 rounded-xl border border-dashed text-xs flex items-center justify-center gap-1.5 transition-colors ${
            accentColor === 'green' ? 'border-green-800/60 text-green-700 hover:text-green-400 hover:border-green-600'
            : accentColor === 'orange' ? 'border-orange-800/60 text-orange-700 hover:text-orange-400 hover:border-orange-600'
            : 'border-red-800/60 text-red-700 hover:text-red-400 hover:border-red-600'
          }`}
        >
          + Добавить категорию
        </button>
      </div>
    </div>
  )
}

function PlanInput({ value, accentColor, onChange, onSave }: {
  value: number
  accentColor: 'green' | 'orange' | 'red'
  onChange: (v: string) => void
  onSave: () => void
}) {
  const [focused, setFocused] = useState(false)
  const [raw, setRaw] = useState('')
  const ref = useRef<HTMLInputElement>(null)

  const ringColor = { green: 'focus:ring-green-500', orange: 'focus:ring-orange-500', red: 'focus:ring-red-500' }

  const displayValue = focused
    ? raw
    : value > 0 ? value.toLocaleString('ru-RU') : ''

  const handleFocus = () => {
    setFocused(true)
    setRaw(value > 0 ? String(value) : '')
  }

  const handleBlur = () => {
    setFocused(false)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '')
    setRaw(digits)
    onChange(digits)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      ref.current?.blur()
      onSave()
    }
  }

  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      value={displayValue}
      placeholder="0"
      onFocus={handleFocus}
      onBlur={handleBlur}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      className={`w-24 bg-gray-300 dark:bg-gray-700 text-gray-900 dark:text-white text-right px-2 py-1.5 rounded-lg focus:outline-none focus:ring-2 text-sm ${ringColor[accentColor]}`}
    />
  )
}
