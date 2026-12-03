'use client'

import { IconTile, Glyph } from './Icon'

export interface MenuItem {
  icon: string // название рисунка из Icon.tsx
  tone: string
  label: string
  active?: boolean
  onClick: () => void
}

interface Props {
  sections: MenuItem[]   // разделы приложения
  actions: MenuItem[]    // счета, перевод, автоматизация, тема
  onClose: () => void
}

// Меню, раскрывающееся слева. Любой пункт закрывает меню.
export default function SideMenu({ sections, actions, onClose }: Props) {
  const Group = ({ items }: { items: MenuItem[] }) => (
    <div className="rounded-2xl bg-gray-200 dark:bg-gray-800 overflow-hidden divide-y divide-gray-300 dark:divide-gray-700/60">
      {items.map(it => (
        <button key={it.label} onClick={() => { onClose(); it.onClick() }}
          aria-current={it.active ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left ${it.active ? 'bg-green-900/20 font-bold' : 'font-medium'} text-gray-900 dark:text-white`}>
          <IconTile name={it.icon} tone={it.tone} size="sm" />
          <span className="flex-1">{it.label}</span>
          <Glyph name="chevron" className="w-4 h-4 text-gray-500" />
        </button>
      ))}
    </div>
  )
  return (
    <div className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <nav className="h-full w-72 max-w-[80%] bg-gray-100 dark:bg-gray-900 border-r border-gray-300 dark:border-gray-700 p-3 overflow-y-auto"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-2 mb-3">
          <span className="text-gray-900 dark:text-white font-bold text-lg"><span className="flex items-center gap-2"><IconTile name="wallet" tone="green" size="sm" />Финик</span></span>
          <button onClick={onClose} aria-label="Закрыть меню" className="text-gray-500 w-9 h-9 flex items-center justify-center rounded-full hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
        </div>
        <Group items={sections} />
        <div className="h-3" />
        <Group items={actions} />
      </nav>
    </div>
  )
}
