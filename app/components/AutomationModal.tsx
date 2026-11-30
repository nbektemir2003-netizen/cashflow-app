'use client'

import { useEffect, useState } from 'react'
import { getStoredToken, createWalletToken, hasWalletToken, NO_TABLE } from '../lib/walletToken'

interface Props {
  userId: string | null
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

export default function AutomationModal({ userId, onClose }: Props) {
  const [hasToken, setHasToken] = useState<boolean | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<'' | 'token' | 'url'>('')
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null)

  const endpoint = typeof window !== 'undefined' ? `${window.location.origin}/api/wallet` : '/api/wallet'

  useEffect(() => {
    if (!userId) return
    setToken(getStoredToken(userId))
    hasWalletToken(userId).then(setHasToken)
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

  const runTest = async () => {
    if (!token) return
    setBusy(true); setTest(null)
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, amount: '1,00 ₸', merchant: 'Тест из приложения', timestamp: new Date().toISOString() }),
      })
      const data = await res.json().catch(() => ({}))
      setTest(res.ok && data.ok
        ? { ok: true, text: 'Тестовая оплата 1 ₸ отправлена. Она появится в «Неразобранных» (в «Месяце»); потом её можно удалить.' }
        : { ok: false, text: data.error || `Ошибка ${res.status}` })
    } catch {
      setTest({ ok: false, text: 'Нет связи с сервером' })
    }
    setBusy(false)
  }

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
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">3. НАСТРОЙКА НА IPHONE (ОДИН РАЗ)</div>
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
                    <code className="text-xs">merchant</code> — так же, но свойство <b>«Продавец»</b> (название магазина)
                  </Step>
                  <Step n={5}>Нажмите «Далее», выберите <b>«Запускать немедленно»</b> (не «Спрашивать перед запуском»), отключите «Уведомлять при запуске» и нажмите «Готово».</Step>
                </ol>
                <div className="text-gray-500 text-xs mt-2 leading-relaxed">Названия пунктов в «Командах» могут слегка отличаться по версиям iOS. Если что-то не находится — пришлите скриншот экрана, разберёмся.</div>
              </div>

              {/* 4. Проверка */}
              <div>
                <div className="text-gray-600 dark:text-gray-400 text-xs font-bold mb-2">4. ПРОВЕРКА СВЯЗИ</div>
                <button onClick={runTest} disabled={busy || !token}
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-40">
                  Отправить тестовую оплату (1 ₸)
                </button>
                {!token && <div className="mt-1.5 text-gray-500 text-xs">Сначала создайте ключ (или перевыпустите), чтобы он был на этом устройстве.</div>}
                {test && <div className={`mt-2 text-xs leading-relaxed ${test.ok ? 'text-green-400' : 'text-red-400'}`}>{test.text}</div>}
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
