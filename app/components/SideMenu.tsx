'use client'

export interface MenuItem {
  icon: string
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
  const Item = (it: MenuItem) => (
    <button key={it.label} onClick={() => { onClose(); it.onClick() }}
      aria-current={it.active ? 'page' : undefined}
      className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium text-left transition-colors ${
        it.active ? 'bg-green-600/20 text-green-400' : 'text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-800'
      }`}>
      <span className="text-lg w-6 text-center">{it.icon}</span>
      <span>{it.label}</span>
    </button>
  )
  return (
    <div className="fixed inset-0 z-50 bg-black/70" onClick={onClose}>
      <nav className="h-full w-72 max-w-[80%] bg-gray-100 dark:bg-gray-900 border-r border-gray-300 dark:border-gray-700 p-3 overflow-y-auto"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-2 mb-3">
          <span className="text-gray-900 dark:text-white font-bold text-lg">💸 Финик</span>
          <button onClick={onClose} aria-label="Закрыть меню" className="text-gray-500 w-9 h-9 flex items-center justify-center rounded-full hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
        </div>
        <div className="space-y-1">{sections.map(Item)}</div>
        <div className="h-px bg-gray-300 dark:bg-gray-700 my-3" />
        <div className="space-y-1">{actions.map(Item)}</div>
      </nav>
    </div>
  )
}
