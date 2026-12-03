'use client'

import { useEffect, useState } from 'react'
import { getStoredToken, createWalletToken, hasWalletToken, NO_TABLE } from '../lib/walletToken'
import { loadWalletLog, WalletLogRow } from '../lib/walletLog'
import { MerchantRule, RuleKind } from '../lib/merchantRules'
import { Category } from '../lib/types'
import AutomationGuide from './AutomationGuide'
import { Glyph, IconTile } from './Icon'

interface Props {
  userId: string | null
  rules: MerchantRule[]
  categories: Category[]
  onDeleteRule: (key: string, kind: RuleKind) => void
  onClose: () => void
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch {}
  try {
    const ta = document.createElement('textarea')
    ta.value = text; document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok
  } catch { return false }
}

export default function AutomationModal({ userId, rules, categories, onDeleteRule, onClose }: Props) {
  const [hasToken, setHasToken] = useState<boolean | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<'' | 'token' | 'url'>('')
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null)
  const [log, setLog] = useState<WalletLogRow[]>([])
  const [logError, setLogError] = useState('')
  const [logLoading, setLogLoading] = useState(false)

  const refreshLog = async () => {
    setLogLoading(true)
    const res = await loadWalletLog()
    setLog(res.rows)
    setLogError(res.error === 'NO_TABLE' ? 'Журнал появится после обновления SQL: выполните файл supabase-wallet.sql в Supabase целиком.' : res.error || '')
    setLogLoading(false)
  }

  const endpoint = typeof window !== 'undefined' ? `${window.location.origin}/api/wallet` : '/api/wallet'

  useEffect(() => {
    if (!userId) return
    setToken(getStoredToken(userId))
    hasWalletToken(userId).then(setHasToken)
    refreshLog()
  }, [userId])

  const create = async () => {
    if (!userId) return
    if (hasToken && !confirm('Старый ключ перестанет работать, и команду на iPhone придётся обновить. Продолжить?')) return
    setBusy(true); setError(''); setTest(null)
    const res = await createWalletToken(userId)
    setBusy(false)
    if (res.error === NO_TABLE) setError('В Supabase ещё не выполнен SQL для автоматизации. Выполните файл supabase-wallet.sql в SQL Editor и повторите.')
    else if (res.error) setError(res.error)
    else { setToken(res.token!); setHasToken(true) }
  }

  const copy = async (what: 'token' | 'url', text: string) => {
    if (await copyText(text)) { setCopied(what); setTimeout(() => setCopied(''), 1800) }
    else window.prompt('Скопируйте вручную', text) // если телефон не дал скопировать сам
  }

  const send = async (payload: Record<string, unknown>, okText: string) => {
    if (!token) return
    setBusy(true); setTest(null)
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, ...payload }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.ok && data.ignored) setTest({ ok: false, text: `Уведомление пропущено: ${data.reason}` })
      else if (res.ok && data.ok) setTest({ ok: true, text: okText })
      else setTest({ ok: false, text: data.error || `Ошибка ${res.status}` })
    } catch {
      setTest({ ok: false, text: 'Нет связи с сервером' })
    }
    setBusy(false)
    refreshLog()
  }

  const runTest = () => send(
    { amount: '1,00 ₸', merchant: 'Тест из приложения', timestamp: new Date().toISOString() },
    'Тестовая оплата 1 ₸ отправлена. Она появится в «Неразобранных» (в «Месяце»); потом её можно удалить.',
  )
  const runNotificationTest = () => send(
    { source: 'test', text: 'Покупка: 1 ₸. Тест уведомления. Доступно: 1 000 ₸' },
    'Тестовое уведомление разобрано: оплата 1 ₸ «Тест уведомления» появится в «Неразобранных» (в «Месяце»).',
  )

  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-end justify-center" onClick={onClose}>
      <div className="bg-gray-100 dark:bg-gray-900 rounded-t-2xl w-full max-w-md border-t border-gray-300 dark:border-gray-700 max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <div className="text-gray-900 dark:text-white font-bold text-base"><Glyph name="bolt" className="w-5 h-5 inline-block align-[-4px] mr-1.5" />Автоматизация</div>
            <div className="text-gray-500 text-xs mt-0.5">Оплаты сами попадают в «Финик»</div>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-900 dark:hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
        </div>

        <div className="px-5 pb-6 space-y-5">
          {!userId ? (
            <div className="bg-blue-900/20 border border-blue-800/30 rounded-xl p-3 text-sm text-gray-700 dark:text-gray-300">
              Для автоматизации нужен вход в аккаунт: оплаты приходят через облако. Меню ☰ → «Войти для синхронизации».
            </div>
          ) : (
            <>
              {/* Ключ: целиком не показываем, чтобы он не попадал на скриншоты */}
              <div className="bg-gray-200 dark:bg-gray-800 rounded-xl p-3">
                <div className="flex items-center gap-3">
                  <IconTile name="shield" tone="green" />
                  <div className="flex-1 min-w-0">
                    <div className="text-gray-900 dark:text-white text-sm font-semibold">Ваш ключ</div>
                    <div className="text-gray-500 text-xs truncate">
                      {token ? `${token.slice(0, 6)}••••••••` : hasToken ? 'создан на другом устройстве' : 'ещё не создан'}
                    </div>
                  </div>
                  {token ? (
                    <button onClick={() => copy('token', token)} className="px-3 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-bold whitespace-nowrap">
                      {copied === 'token' ? '✓' : 'Копировать'}
                    </button>
                  ) : !hasToken && (
                    <button onClick={create} disabled={busy} className="px-3 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50">Создать</button>
                  )}
                </div>
                {hasToken && (
                  <button onClick={create} disabled={busy} className="mt-2 text-gray-500 hover:text-gray-900 dark:hover:text-white text-xs disabled:opacity-50">↻ Перевыпустить ключ</button>
                )}
                {error && <div className="mt-2 text-red-400 text-xs leading-relaxed">{error}</div>}
              </div>

              <AutomationGuide
                hasKey={!!token}
                copied={copied}
                onCopyToken={() => token && copy('token', token)}
                onCopyUrl={() => copy('url', endpoint)}
              />

              {/* 5. Проверка */}
              <div>
                <div className="text-gray-900 dark:text-white text-sm font-semibold mb-2">Проверить связь</div>
                <button onClick={runTest} disabled={busy || !token}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-40">
                  Тест: Apple Pay (1 ₸)
                </button>
                <button onClick={runNotificationTest} disabled={busy || !token}
                  className="ml-2 px-3 py-2 rounded-xl bg-blue-600/70 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-40">
                  Тест: уведомление
                </button>
                {!token && <div className="mt-1.5 text-gray-500 text-xs">Нужен ключ на этом устройстве.</div>}
                {test && <div className={`mt-2 text-xs leading-relaxed ${test.ok ? 'text-green-400' : 'text-red-400'}`}>{test.text}</div>}
              </div>

              {/* Журнал */}
              <details className="group">
                <summary className="cursor-pointer list-none flex items-center justify-between py-2 border-t border-gray-300 dark:border-gray-800 text-gray-900 dark:text-white text-sm font-semibold">
                  Журнал событий<Glyph name="chevron" className="w-4 h-4 text-gray-500 transition-transform group-open:rotate-90" />
                </summary>
                <div className="flex items-center justify-end mb-2">
                  <button onClick={refreshLog} disabled={logLoading} className="text-blue-400 hover:text-blue-300 text-xs disabled:opacity-50">
                    {logLoading ? '…' : '↻ Обновить'}
                  </button>
                </div>
                {logError && <div className="text-yellow-500 text-xs leading-relaxed">{logError}</div>}
                {!logError && log.length === 0 && <div className="text-gray-500 text-xs">Пока пусто. События появятся после первой оплаты или теста.</div>}
                <div className="space-y-2">
                  {log.map(r => {
                    const st = r.status || ''
                    const color = st.startsWith('создан') ? 'text-green-400' : st.startsWith('пропущено') || st.startsWith('дубль') ? 'text-yellow-500' : 'text-red-400'
                    const d = new Date(r.created_at)
                    return (
                      <div key={r.id} className="bg-gray-200 dark:bg-gray-800 rounded-lg p-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-gray-500">{d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}, {d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                          <span className="text-gray-500 uppercase text-[10px]">{r.source}</span>
                        </div>
                        <div className={`text-xs font-medium mt-0.5 ${color}`}>{st}</div>
                        {r.raw && <div className="text-gray-600 dark:text-gray-400 text-xs mt-1 break-words whitespace-pre-wrap line-clamp-4">{r.raw}</div>}
                      </div>
                    )
                  })}
                </div>
              </details>

              {/* Запомненные магазины */}
              <details className="group !mt-0">
                <summary className="cursor-pointer list-none flex items-center justify-between py-2 border-t border-gray-300 dark:border-gray-800 text-gray-900 dark:text-white text-sm font-semibold">
                  Запомненные магазины{rules.length > 0 ? ` (${rules.length})` : ''}<Glyph name="chevron" className="w-4 h-4 text-gray-500 transition-transform group-open:rotate-90" />
                </summary>
                {rules.length === 0 ? (
                  <div className="text-gray-500 text-xs leading-relaxed">
                    Пока пусто. Выберите категорию для оплаты в «Неразобранных» — магазин запомнится, и следующие оплаты там попадут в эту категорию сами.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {[...rules].sort((a, b) => a.name.localeCompare(b.name)).map(r => {
                      const cat = categories.find(c => c.id === r.category)
                      return (
                        <div key={r.kind + r.key} className="flex items-center gap-2 bg-gray-200 dark:bg-gray-800 rounded-lg px-2.5 py-2">
                          <IconTile emoji={cat?.icon ?? '📦'} size="sm" />
                          <div className="flex-1 min-w-0">
                            <div className="text-gray-900 dark:text-white text-sm truncate">{r.name}</div>
                            <div className="text-gray-500 text-xs truncate">
                              {r.kind === 'income' ? 'доход' : 'расход'} → {cat ? cat.name : 'категория удалена'}
                            </div>
                          </div>
                          <button onClick={() => onDeleteRule(r.key, r.kind)} title="Забыть этот магазин"
                            className="text-gray-500 hover:text-red-400 w-7 h-7 flex items-center justify-center rounded-full">✕</button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </details>

              <details className="group !mt-0">
                <summary className="cursor-pointer list-none flex items-center justify-between py-2 border-y border-gray-300 dark:border-gray-800 text-gray-900 dark:text-white text-sm font-semibold">
                  Как это работает<Glyph name="chevron" className="w-4 h-4 text-gray-500 transition-transform group-open:rotate-90" />
                </summary>
                <ul className="mt-2 space-y-1.5 text-gray-600 dark:text-gray-400 text-xs leading-relaxed list-disc pl-4">
                  <li>Оплаты попадают в «Неразобранные», вы выбираете категорию — магазин запомнится.</li>
                  <li>Карта выбирается по слову банка (kaspi, freedom) в «Счетах и остатках».</li>
                  <li>Одна и та же оплата из Wallet и уведомления учитывается один раз.</li>
                  <li>Реклама, кэшбэк и отклонённые платежи пропускаются.</li>
                  <li>Номера карт приложению не нужны.</li>
                </ul>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
