'use client'

// Выбор категории с нашими значками. Обычный выпадающий список <select> умеет показывать только эмодзи,
// поэтому здесь своя кнопка и список, выезжающий снизу.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Category } from '../lib/types'
import { UNSORTED_CATEGORY_ID, UNSORTED_INCOME_CATEGORY_ID } from '../lib/data'
import { Glyph, IconTile } from './Icon'

interface Props {
  categories: Category[]
  value: string // '' — ничего не выбрано
  onChange: (categoryId: string) => void
  kinds?: Category['group'][] // какие разделы показывать (по умолчанию все)
  hideUnsorted?: boolean // не предлагать «Неразобранные»
}

const GROUPS: { key: Category['group']; title: string }[] = [
  { key: 'income', title: 'Доходы' },
  { key: 'mandatory', title: 'Обязательные' },
  { key: 'current', title: 'Текущие' },
]

export default function CategoryPicker({ categories, value, onChange, kinds, hideUnsorted }: Props) {
  const [open, setOpen] = useState(false)
  const current = categories.find(c => c.id === value)
  const groups = GROUPS.filter(g => !kinds || kinds.includes(g.key)).map(g => ({
    ...g,
    list: categories.filter(c => c.group === g.key && (!hideUnsorted || (c.id !== UNSORTED_CATEGORY_ID && c.id !== UNSORTED_INCOME_CATEGORY_ID))),
  })).filter(g => g.list.length > 0)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="w-full flex items-center gap-2.5 bg-gray-200 dark:bg-gray-800 rounded-xl p-2 text-left">
        {current ? <IconTile emoji={current.icon} size="sm" /> : <IconTile name={value ? 'box' : 'plus'} tone="gray" size="sm" />}
        <span className={`flex-1 min-w-0 truncate text-sm ${current ? 'text-gray-900 dark:text-white' : 'text-gray-500'}`}>
          {current ? current.name : value ? 'Категория удалена' : 'Выбрать категорию…'}
        </span>
        <Glyph name="chevron" className="w-4 h-4 text-gray-500 flex-shrink-0 rotate-90" />
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-end justify-center" onClick={e => { e.stopPropagation(); setOpen(false) }}>
          <div role="dialog" aria-label="Категория" onClick={e => e.stopPropagation()}
            className="bg-gray-100 dark:bg-gray-900 rounded-t-2xl w-full max-w-md border-t border-gray-300 dark:border-gray-700 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <span className="text-gray-900 dark:text-white font-bold text-base">Категория</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Закрыть"
                className="w-8 h-8 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
            </div>
            <div className="overflow-y-auto px-3 pb-5">
              {groups.map(g => (
                <div key={g.key}>
                  <div className="text-gray-500 text-xs font-bold uppercase px-2 pt-3 pb-1">{g.title}</div>
                  {g.list.map(c => (
                    <button type="button" key={c.id} aria-pressed={c.id === value}
                      onClick={() => { setOpen(false); onChange(c.id) }}
                      className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-xl text-left ${c.id === value ? 'bg-green-900/20' : 'hover:bg-gray-200 dark:hover:bg-gray-800'}`}>
                      <IconTile emoji={c.icon} size="sm" />
                      <span className="flex-1 min-w-0 truncate text-sm text-gray-900 dark:text-white">{c.name}</span>
                      {c.id === value && <span className="text-green-400 font-bold">✓</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
