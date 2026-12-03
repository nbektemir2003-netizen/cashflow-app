'use client'

// «На что ушли деньги»: круговая диаграмма расходов по категориям за месяц или за год.
// Суммы по категории считаются так же, как на вкладке «Месяц» (вычитания уменьшают расход).
import { useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import { MONTHS_RU, fmt } from '../lib/data'
import { Transaction, Category } from '../lib/types'
import { EmojiGlyph } from './Icon'

const COLORS = ['#3b82f6', '#f97316', '#22c55e', '#ec4899', '#a855f7', '#eab308', '#14b8a6', '#ef4444', '#6366f1', '#84cc16', '#06b6d4', '#b45309']
const REST_COLOR = '#94a3b8'

const percent = (part: number, total: number) => {
  const p = (part / total) * 100
  return p < 1 ? '<1%' : `${Math.round(p)}%`
}

export default function SpendingPie({ transactions, categories }: { transactions: Transaction[]; categories: Category[] }) {
  const now = new Date()
  const year = now.getFullYear()
  const [month, setMonth] = useState(now.getMonth())
  const [wholeYear, setWholeYear] = useState(false)
  const [selected, setSelected] = useState('')

  const sums: Record<string, number> = {}
  for (const t of transactions) {
    const d = new Date(t.timestamp)
    if (d.getFullYear() !== year || (!wholeYear && d.getMonth() !== month)) continue
    sums[t.categoryId] = (sums[t.categoryId] || 0) + t.amount
  }
  const slices = categories
    .filter(c => c.group !== 'income')
    .map(c => ({ id: c.id, name: c.name, icon: c.icon, value: Math.round((sums[c.id] || 0) * 100) / 100 }))
    .filter(s => s.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((s, i) => ({ ...s, color: COLORS[i] ?? REST_COLOR }))
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const active = slices.find(s => s.id === selected)

  const goMonth = (m: number) => { setMonth(m); setSelected('') }
  const toggle = (id: string) => setSelected(prev => (prev === id ? '' : id))
  const arrow = 'w-8 h-8 rounded-full bg-gray-300 dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-30'

  return (
    <div className="bg-gray-200 dark:bg-gray-800 rounded-xl p-4 mb-5">
      <div className="text-gray-900 dark:text-white font-bold text-sm mb-3">На что ушли деньги</div>

      <div className="grid grid-cols-2 gap-1 bg-gray-300 dark:bg-gray-900 rounded-xl p-1 mb-3">
        {([[false, 'Месяц'], [true, `Весь ${year}`]] as const).map(([v, label]) => (
          <button key={label} onClick={() => { setWholeYear(v); setSelected('') }} aria-pressed={wholeYear === v}
            className={`py-1.5 rounded-lg text-sm font-semibold ${wholeYear === v ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'}`}>{label}</button>
        ))}
      </div>

      {!wholeYear && (
        <div className="flex items-center justify-between mb-1">
          <button onClick={() => goMonth(month - 1)} disabled={month === 0} aria-label="Предыдущий месяц" className={arrow}>←</button>
          <span className="text-gray-900 dark:text-white text-sm font-semibold">{MONTHS_RU[month]}</span>
          <button onClick={() => goMonth(month + 1)} disabled={month >= now.getMonth()} aria-label="Следующий месяц" className={arrow}>→</button>
        </div>
      )}

      {slices.length === 0 ? (
        <div className="py-10 text-center text-gray-500 text-sm">Расходов за это время нет</div>
      ) : (
        <>
          <div className="relative">
            <ResponsiveContainer width="100%" height={230}>
              <PieChart>
                <Pie data={slices} dataKey="value" nameKey="name" innerRadius={74} outerRadius={108} startAngle={90} endAngle={-270}
                  paddingAngle={slices.length > 1 ? 1 : 0} minAngle={3} stroke="none" isAnimationActive={false}
                  onClick={(_, i) => toggle(slices[i].id)}>
                  {slices.map(s => (
                    <Cell key={s.id} fill={s.color} opacity={active && active.id !== s.id ? 0.25 : 1} cursor="pointer" />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <div className="text-gray-500 text-xs max-w-[130px] truncate">{active ? active.name : 'Всего расходов'}</div>
              <div className="text-gray-900 dark:text-white font-bold text-[15px] tabular-nums">{fmt(active ? active.value : total)}</div>
              {active && <div className="text-gray-500 text-xs">{percent(active.value, total)}</div>}
            </div>
          </div>

          <div className="mt-2">
            {slices.map(s => (
              <button key={s.id} onClick={() => toggle(s.id)} aria-pressed={selected === s.id}
                className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left ${selected === s.id ? 'bg-gray-300 dark:bg-gray-700' : ''}`}>
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                <span className="flex-shrink-0 text-gray-600 dark:text-gray-400"><EmojiGlyph emoji={s.icon} className="w-4 h-4" /></span>
                <span className="flex-1 min-w-0 truncate text-sm text-gray-900 dark:text-white">{s.name}</span>
                <span className="text-xs text-gray-500 whitespace-nowrap tabular-nums">{fmt(s.value)}</span>
                <span className="w-9 text-right text-sm font-semibold text-gray-900 dark:text-white tabular-nums">{percent(s.value, total)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
