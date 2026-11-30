import { Account } from '../lib/types'
import { fmt } from '../lib/data'
import { isSavings, accountStyle } from '../lib/accounts'

interface Props {
  accounts: Account[]
  balances: Record<string, number>
  opening: number
  closing: number
  onOpenAccounts?: () => void
}

// Компактная полоса остатков, закреплённая в шапке: карты и наличные, начальный и конечный остаток.
// Накопления (депозит) здесь не показываются — они в блоке «Накопления» вкладки «Месяц», но входят в итог.
export default function BalancesBar({ accounts, balances, opening, closing, onOpenAccounts }: Props) {
  const cards = accounts.filter(a => !isSavings(a))
  const hasSavings = accounts.some(isSavings)
  return (
    <div className="border-t border-gray-200 dark:border-gray-800">
      <div className="max-w-lg mx-auto px-3 py-1.5">
        <div className="flex gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
          {cards.map(a => {
            const bal = balances[a.id] ?? 0
            return (
              <button
                key={a.id}
                onClick={onOpenAccounts}
                title="Счета: переименовать, добавить карту"
                className="flex-1 min-w-[92px] bg-gray-200 dark:bg-gray-800 rounded-lg px-1.5 py-1 text-center border border-gray-300 dark:border-gray-700/50 hover:border-gray-500 transition-colors"
              >
                <div className="text-gray-600 dark:text-gray-400 text-[10px] leading-none truncate flex items-center justify-center gap-1">
                  <span className={`inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 ${accountStyle(a).dot}`} />
                  <span className="truncate">{a.icon} {a.name}</span>
                </div>
                <div className={`font-bold text-xs mt-1 whitespace-nowrap ${bal >= 0 ? 'text-gray-900 dark:text-white' : 'text-red-400'}`}>{fmt(bal)}</div>
              </button>
            )
          })}
          <button
            onClick={onOpenAccounts}
            title="Добавить карту или счёт"
            className="flex-shrink-0 w-8 rounded-lg border border-dashed border-gray-400 dark:border-gray-600 text-gray-500 hover:text-gray-900 dark:hover:text-white hover:border-gray-500 text-base flex items-center justify-center"
          >＋</button>
        </div>
        <div className="flex justify-between gap-2 text-[11px] mt-1.5 text-gray-600 dark:text-gray-400">
          <span className="whitespace-nowrap">Начальный <b className="text-gray-900 dark:text-white">{fmt(opening)}</b></span>
          <span className="whitespace-nowrap" title={hasSavings ? 'Итог по всем счетам, включая накопления' : undefined}>
            Конечный <b className={closing >= 0 ? 'text-green-400' : 'text-red-400'}>{fmt(closing)}</b>{hasSavings && <span className="text-gray-500"> *</span>}
          </span>
        </div>
      </div>
    </div>
  )
}
