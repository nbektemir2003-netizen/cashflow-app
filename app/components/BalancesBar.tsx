import { Account } from '../lib/types'
import { EmojiGlyph, Glyph } from './Icon'
import { fmt } from '../lib/data'
import { isSavings, accountStyle } from '../lib/accounts'

interface Props {
  accounts: Account[]
  balances: Record<string, number>
  opening: number
  closing: number
  mismatches?: Record<string, { bank: number }> // карты, где остаток не сходится с банком
  onHideMismatch?: (accountId: string) => void
  onOpenAccounts?: () => void
}

// Компактная полоса остатков, закреплённая в шапке: карты и наличные, начальный и конечный остаток.
// Накопления (депозит) здесь не показываются — они на экране «Счета и остатки», но входят в итог.
export default function BalancesBar({ accounts, balances, opening, closing, mismatches, onHideMismatch, onOpenAccounts }: Props) {
  const cards = accounts.filter(a => !isSavings(a))
  const hasSavings = accounts.some(isSavings)
  return (
    <div className="border-t border-gray-200 dark:border-gray-800">
      <div className="max-w-lg mx-auto px-3 py-2">
        {/* Сетка в 2 колонки: цифры крупные и не обрезаются; цвет карточки — как на экране «Счета и карты» */}
        <div className="grid grid-cols-2 gap-2">
          {cards.map(a => {
            const bal = balances[a.id] ?? 0
            const long = fmt(bal).length > 13
            const warn = mismatches?.[a.id]
            return (
              // Крестик — отдельная кнопка поверх карточки: кнопку внутрь кнопки вложить нельзя
              <div key={a.id} className="relative min-w-0 flex">
              <button
                onClick={onOpenAccounts}
                title="Счета: переименовать, добавить карту"
                className={`flex-1 min-w-0 flex flex-col justify-start text-left rounded-xl px-3 py-2 bg-gradient-to-br shadow-sm active:scale-[0.98] transition-transform ${accountStyle(a).card}`}
              >
                <div className="flex items-center gap-1.5 text-white/80 text-xs leading-none">
                  <EmojiGlyph emoji={a.icon} className="w-4 h-4 flex-shrink-0" /><span className="truncate">{a.name}</span>
                </div>
                <div className={`font-bold mt-1.5 whitespace-nowrap tabular-nums leading-tight ${long ? 'text-[15px]' : 'text-base'} ${bal >= 0 ? 'text-white' : 'text-red-200'}`}>{fmt(bal)}</div>
                {warn && (
                  <div className="mt-1 text-[11px] leading-tight font-medium text-yellow-950 bg-yellow-300 rounded-md pl-1.5 pr-7 py-1 min-h-[28px]"><Glyph name="alert" className="w-3 h-3 inline-block align-[-2px] mr-1" />в банке {fmt(warn.bank)}</div>
                )}
              </button>
              {warn && onHideMismatch && (
                <button onClick={() => onHideMismatch(a.id)} aria-label="Убрать предупреждение" title="Убрать предупреждение"
                  className="absolute right-3 bottom-2 w-7 h-7 rounded-md flex items-center justify-center text-yellow-950 text-sm font-bold hover:bg-yellow-400">✕</button>
              )}
              </div>
            )
          })}
          {/* Кнопка «＋» занимает свободную ячейку; при чётном числе карт новую добавляют с любой карточки */}
          {cards.length % 2 === 1 && (
            <button
              onClick={onOpenAccounts}
              title="Добавить карту или счёт"
              className="rounded-xl border border-dashed border-gray-400 dark:border-gray-600 text-gray-500 hover:text-gray-900 dark:hover:text-white hover:border-gray-500 flex items-center justify-center gap-1 text-sm min-h-[54px]"
            >＋ <span className="text-xs">карта или счёт</span></button>
          )}
        </div>
        <button onClick={onOpenAccounts} className="w-full flex justify-between gap-2 text-xs mt-2 text-gray-600 dark:text-gray-400">
          <span className="whitespace-nowrap">Начальный <b className="text-gray-900 dark:text-white">{fmt(opening)}</b></span>
          <span className="whitespace-nowrap" title={hasSavings ? 'Итог по всем счетам, включая накопления' : undefined}>
            Конечный <b className={closing >= 0 ? 'text-green-400' : 'text-red-400'}>{fmt(closing)}</b>{hasSavings && <span className="text-gray-500"> *</span>}
          </span>
        </button>
      </div>
    </div>
  )
}
