'use client'

import { useEffect, useState } from 'react'
import { getStoredToken, createWalletToken, hasWalletToken, NO_TABLE } from '../lib/walletToken'
import { loadWalletLog, WalletLogRow } from '../lib/walletLog'
import { MerchantRule, RuleKind } from '../lib/merchantRules'
import { Category } from '../lib/types'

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

  const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex gap-2.5">
      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-gray-300 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs flex items-center justify-center font-bold mt-0.5">{n}</span>
      <span className="text-gray-700 dark:text-gray-300 text-sm leading-relaxed">{children}</span>
    </li>
  )

  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-end justify-center" onClick={onClose}>
      <div className="bg-gray-100 dark:bg-gray-900 rounded-t-2xl w-full max-w-md border-t border-gray-300 dark:border-gray-700 max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <div className="text-gray-900 dark:text-white font-bold text-base">⚡ Автоматизация расходов</div>
            <div className="text-gray-500 text-xs mt-0.5">Оплаты из Apple Wallet сами попадают в «Финик»</div>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-900 dark:hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-300 dark:hover:bg-gray-700">✕</button>
        </div>

        <div className="px-5 pb-6 space-y-5">
          {!userId ? (
            <div className="bg-blue-900/20 border border-blue-800/30 rounded-xl p-3 text-sm text-gray-700 dark:text-gray-300">
              Для автоматизации нужен вход в аккаунт: оплаты приходят через облако. Нажмите ☁/↗ в шапке и войдите.
            </div>
          ) : (
            <>
              {/* 1. Ключ */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">1. ВАШ КЛЮЧ</div>
                {token ? (
                  <div className="flex gap-2">
                    <input readOnly value={token} onFocus={e => e.target.select()}
                      className="flex-1 min-w-0 bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white text-xs font-mono p-3 rounded-xl focus:outline-none" />
                    <button onClick={() => copy('token', token)} className="px-3 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-bold whitespace-nowrap">
                      {copied === 'token' ? '✓' : 'Копировать'}
                    </button>
                  </div>
                ) : hasToken ? (
                  <div className="text-gray-600 dark:text-gray-400 text-sm">Ключ уже создан на другом устройстве. Здесь его не видно — если нужен, перевыпустите (старый перестанет работать).</div>
                ) : (
                  <div className="text-gray-600 dark:text-gray-400 text-sm">Ключ ещё не создан.</div>
                )}
                <button onClick={create} disabled={busy}
                  className="mt-2 px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-gray-500 text-xs disabled:opacity-50">
                  {hasToken ? '↻ Перевыпустить ключ' : '＋ Создать ключ'}
                </button>
                {error && <div className="mt-2 text-red-400 text-xs leading-relaxed">{error}</div>}
              </div>

              {/* 2. Адрес */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">2. АДРЕС ДЛЯ КОМАНДЫ</div>
                <div className="flex gap-2">
                  <input readOnly value={endpoint} onFocus={e => e.target.select()}
                    className="flex-1 min-w-0 bg-gray-200 dark:bg-gray-800 text-gray-900 dark:text-white text-xs font-mono p-3 rounded-xl focus:outline-none" />
                  <button onClick={() => copy('url', endpoint)} className="px-3 rounded-xl bg-gray-300 dark:bg-gray-700 text-gray-900 dark:text-white text-xs font-bold whitespace-nowrap">
                    {copied === 'url' ? '✓' : 'Копировать'}
                  </button>
                </div>
              </div>

              {/* 3. Команда на iPhone */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">3. APPLE PAY — ТРИГГЕР «WALLET» (НА IPHONE, ОДИН РАЗ)</div>
                <div className="bg-yellow-900/20 border border-yellow-800/30 rounded-xl p-3 mb-3 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                  📱 Это делается <b>не здесь, а на iPhone</b>, в приложении <b>«Команды»</b> (иконка с фиолетово-розовыми квадратами). Ключ и адрес из пунктов 1 и 2 скопируйте сюда заранее.
                </div>
                <ol className="space-y-2.5">
                  <Step n={1}>Откройте «Команды» → внизу <b>«Автоматизация»</b> → <b>«+»</b> → выберите <b>«Wallet»</b>. Отметьте карты, оплаты по которым нужно ловить, и нажмите «Далее».</Step>
                  <Step n={2}>В поиске действий найдите и добавьте <b>«Получить содержимое URL»</b>. В поле URL вставьте адрес из пункта 2.</Step>
                  <Step n={3}>Нажмите на стрелку/«Показать больше»: <b>Метод — POST</b>, <b>Тело запроса — JSON</b>.</Step>
                  <Step n={4}>Нажмите «Добавить новое поле» → «Текст», три раза:<br />
                    <code className="text-xs">token</code> — вставьте ваш ключ<br />
                    <code className="text-xs">amount</code> — в значении выберите переменную <b>«Ввод команды»</b>, нажмите на неё ещё раз и выберите свойство <b>«Сумма»</b><br />
                    <code className="text-xs">merchant</code> — так же, но свойство <b>«Продавец»</b> (название магазина)<br />
                    <code className="text-xs">card</code> — так же, но свойство <b>«Карта или пропуск»</b> (по нему оплата попадёт на нужную карту)
                  </Step>
                  <Step n={5}>Нажмите «Далее», выберите <b>«Запускать немедленно»</b> (не «Спрашивать перед запуском»), отключите «Уведомлять при запуске» и нажмите «Готово».</Step>
                </ol>
                <div className="text-gray-500 text-xs mt-2 leading-relaxed">Названия пунктов в «Командах» могут слегка отличаться по версиям iOS. Если что-то не находится — пришлите скриншот экрана, разберёмся.</div>
              </div>

              {/* 4. Уведомления банка */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">4. ОСТАЛЬНЫЕ ОПЛАТЫ — УВЕДОМЛЕНИЯ БАНКА</div>
                <div className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed mb-2">
                  Для оплат без Apple Pay (QR, физическая карта, переводы, онлайн). Делается так же на iPhone, отдельная автоматизация для каждого банка.
                </div>
                <ol className="space-y-2.5">
                  <Step n={1}>«Команды» → «Автоматизация» → «+» → триггер <b>«Уведомление»</b> → приложение банка (<b>Kaspi.kz</b> или <b>Freedom Bank</b>) → «Далее».</Step>
                  <Step n={2}>Действие <b>«Получить содержимое URL»</b>, тот же адрес, <b>POST</b>, тело <b>JSON</b>.</Step>
                  <Step n={3}>Поля (текст):<br />
                    <code className="text-xs">token</code> — ваш ключ<br />
                    <code className="text-xs">text</code> — переменная <b>«Ввод команды»</b> (само уведомление)<br />
                    <code className="text-xs">source</code> — слово <code className="text-xs">kaspi</code> или <code className="text-xs">freedom</code>
                  </Step>
                  <Step n={4}>«Запускать немедленно», «Готово».</Step>
                </ol>
                <div className="text-gray-500 text-xs mt-2 leading-relaxed">
                  Нужная карта определяется по банку: у карты в «Счетах» укажите слово банка (kaspi, freedom…), оплаты из уведомлений с таким же <code className="text-xs">source</code> и из Wallet попадут на неё. Приложение само отличает оплаты и поступления от рекламы, кэшбэка, возвратов и отклонённых платежей. Оплаты идут в «Неразобранные оплаты», пополнения и переводы вам в «Неразобранные поступления». Если оплата и в Wallet, и в уведомлении, она учтётся один раз. Что не распознано, видно в журнале ниже.
                </div>
              </div>

              {/* 5. Проверка */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">5. ПРОВЕРКА СВЯЗИ</div>
                <button onClick={runTest} disabled={busy || !token}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-40">
                  Тест: оплата (1 ₸)
                </button>
                <button onClick={runNotificationTest} disabled={busy || !token}
                  className="ml-2 px-3 py-2 rounded-xl bg-blue-600/70 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-40">
                  Тест: уведомление банка
                </button>
                {!token && <div className="mt-1.5 text-gray-500 text-xs">Сначала создайте ключ (или перевыпустите), чтобы он был на этом устройстве.</div>}
                {test && <div className={`mt-2 text-xs leading-relaxed ${test.ok ? 'text-green-400' : 'text-red-400'}`}>{test.text}</div>}
              </div>

              {/* 6. Журнал */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-gray-600 dark:text-gray-400 text-xs font-bold">6. ЖУРНАЛ (ПОСЛЕДНИЕ СОБЫТИЯ)</div>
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
              </div>

              {/* 7. Запомненные магазины */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">7. ЗАПОМНЕННЫЕ МАГАЗИНЫ</div>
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
                          <div className="flex-1 min-w-0">
                            <div className="text-gray-900 dark:text-white text-sm truncate">{r.name}</div>
                            <div className="text-gray-500 text-xs truncate">
                              {r.kind === 'income' ? '💰 доход' : '🛒 расход'} → {cat ? `${cat.icon} ${cat.name}` : 'категория удалена'}
                            </div>
                          </div>
                          <button onClick={() => onDeleteRule(r.key, r.kind)} title="Забыть этот магазин"
                            className="text-gray-500 hover:text-red-400 w-7 h-7 flex items-center justify-center rounded-full">✕</button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="text-gray-500 text-xs leading-relaxed border-t border-gray-300 dark:border-gray-800 pt-3">
                Приложению не нужны номера карт: передаётся только сумма и название магазина. Оплаты приходят в категорию «📥 Неразобранные» — потом вы разносите их по категориям в «Месяце».
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
