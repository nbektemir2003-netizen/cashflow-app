'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { MONTHS_RU, fmt, DEFAULT_CATEGORIES, DEPOSIT_TOPUP_CATEGORY_ID, UNSORTED_CATEGORY_ID, UNSORTED_INCOME_CATEGORY_ID } from './lib/data'
import { Transaction, AppNotification, Category, Account, Transfer, RecurringPayment } from './lib/types'
import {
  getTransactions, saveTransactions,
  getOpeningBalances, saveOpeningBalances,
  getStoredCategories, saveStoredCategories,
  getMonthlyPlans, saveMonthlyPlans,
  getAccounts, saveAccounts,
  getTransfers, saveTransfers,
  getRecurring, saveRecurring,
  DEFAULT_ACCOUNTS, DEPOSIT_ACCOUNT_ID, mergeWithDefaultCategories,
  getSyncQueue, queueAdd, queueRemove, mergeWithQueue,
  getMerchantRules, saveMerchantRules,
  MonthlyPlans, monthKey,
} from './lib/storage'
import {
  cloudLoadPlan, cloudSavePlan,
  cloudLoadTransactions, cloudSaveTransaction, cloudUploadAllTransactions,
  cloudDeleteTransaction, cloudUpdateTransaction,
  cloudLoadBalances, cloudSaveBalance,
  cloudLoadCategories, cloudSaveCategories,
  cloudLoadAccounts, cloudSaveAccounts,
  cloudLoadTransfers, cloudSaveTransfer, cloudDeleteTransfer,
  cloudLoadRecurring, cloudSaveRecurring,
  cloudLoadMerchantRules, cloudSaveMerchantRules,
} from './lib/cloudStorage'
import { supabase } from './lib/supabase'
import FactView from './components/MonthView'
import AnnualPlanView from './components/AnnualPlanView'
import HistoryView from './components/HistoryView'
import NotificationToast from './components/NotificationToast'
import AuthModal from './components/AuthModal'
import OnboardingModal from './components/OnboardingModal'
import SideMenu from './components/SideMenu'
import QuickAddModal from './components/QuickAddModal'
import { Glyph, IconTile } from './components/Icon'
import { Nunito } from 'next/font/google'
import { loadWalletLog, WalletLogRow } from './lib/walletLog'
import { findBankMismatches } from './lib/reconcile'
import TransferModal from './components/TransferModal'
import BalancesBar from './components/BalancesBar'
import InstallHint from './components/InstallHint'
import AutomationModal from './components/AutomationModal'
import AccountsModal, { AccountFormData } from './components/AccountsModal'
import { computeAccountBalance, computeAccountFlows } from './lib/balances'
import { newAccountId } from './lib/accounts'
import { MerchantRule, RuleKind, learnRule, applyRules } from './lib/merchantRules'

type Tab = 'fact' | 'plan' | 'history'
type AppMode = 'checking' | 'auth' | 'app'

// Мягкий округлый шрифт для названия в шапке (скачивается при сборке и хранится на нашем сайте)
const titleFont = Nunito({ subsets: ['latin', 'cyrillic'], weight: ['600', '800'] })

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'fact', label: 'Месяц', icon: 'calendar' },
  { key: 'plan', label: 'План', icon: 'plan' },
  { key: 'history', label: 'История', icon: 'history' },
]

export default function Home() {
  const now = new Date()
  const [appMode, setAppMode] = useState<AppMode>('checking')
  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [isLight, setIsLight] = useState(false)
  const [showAutomation, setShowAutomation] = useState(false)
  const [showAccounts, setShowAccounts] = useState(false)
  // Момент последней локальной правки операций: сразу после неё фоновое обновление из облака пропускаем
  const lastLocalWrite = useRef(0)

  useEffect(() => {
    setIsLight(!document.documentElement.classList.contains('dark'))
  }, [])

  // Ошибки сохранения в облако больше не глотаются молча
  useEffect(() => {
    const onError = (e: Event) => {
      const msg = String((e as CustomEvent).detail)
      setNotifications(prev => prev.some(n => n.message === msg) ? prev : [...prev, { id: `${Date.now()}-${Math.random()}`, message: msg, categoryName: 'Ошибка сохранения' }])
    }
    window.addEventListener('cloud-sync-error', onError)
    return () => window.removeEventListener('cloud-sync-error', onError)
  }, [])

  const toggleTheme = () => {
    const nextLight = !isLight
    setIsLight(nextLight)
    document.documentElement.classList.toggle('dark', !nextLight)
    localStorage.setItem('theme', nextLight ? 'light' : 'dark')
  }

  const [currentYear, setCurrentYear] = useState(now.getFullYear())
  const [currentMonth, setCurrentMonth] = useState(now.getMonth())
  const [activeTab, setActiveTab] = useState<Tab>('fact')
  const [showMenu, setShowMenu] = useState(false)
  const [showTransfer, setShowTransfer] = useState(false)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [bankRows, setBankRows] = useState<WalletLogRow[]>([]) // уведомления банков — для сверки остатков
  // Предупреждения сверки, убранные крестиком: счёт → время уведомления. Новое уведомление покажется снова.
  const [hiddenMismatches, setHiddenMismatches] = useState<Record<string, number>>({})
  useEffect(() => {
    try { setHiddenMismatches(JSON.parse(localStorage.getItem('cashflow_hidden_mismatches') || '{}')) } catch {}
  }, [])

  const [monthlyPlans, setMonthlyPlans] = useState<MonthlyPlans>({})
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [openingBalances, setOpeningBalances] = useState<Record<string, number>>({})
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES)
  const [accounts, setAccounts] = useState<Account[]>(DEFAULT_ACCOUNTS)
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [recurring, setRecurring] = useState<RecurringPayment[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [lastAction, setLastAction] = useState<{ type: 'transaction' | 'transfer'; id: string } | null>(null)
  const [merchantRules, setMerchantRules] = useState<MerchantRule[]>([])
  // Актуальные значения для фоновых обновлений (замыкания эффектов иначе видели бы устаревшие)
  const txRef = useRef<Transaction[]>([])
  const rulesRef = useRef<MerchantRule[]>([])
  const catsRef = useRef<Category[]>(DEFAULT_CATEGORIES)
  txRef.current = transactions
  rulesRef.current = merchantRules
  catsRef.current = categories

  // Запомненные категории по магазинам: сохраняем локально и в облаке
  const persistRules = (rules: MerchantRule[]) => {
    setMerchantRules(rules)
    rulesRef.current = rules
    saveMerchantRules(rules)
    if (userId) {
      queueAdd('misc', 'rules')
      cloudSaveMerchantRules(userId, rules).then(ok => { if (ok) queueRemove('misc', 'rules') })
    }
  }

  // Неразобранные операции с известным магазином получают запомненную категорию
  const autoCategorize = (list: Transaction[], rules: MerchantRule[], cats: Category[], uid: string | null): Transaction[] => {
    const { txs, changed } = applyRules(list, rules, cats)
    if (changed.length > 0) {
      lastLocalWrite.current = Date.now()
      if (uid) {
        for (const t of changed) {
          queueAdd('txUp', t.id)
          cloudUpdateTransaction(uid, t).then(ok => { if (ok) queueRemove('txUp', t.id) })
        }
      }
    }
    return txs
  }

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        await loadForUser(session.user.id, session.user.email!)
      } else {
        setAppMode('auth')
      }
    }
    init()
  }, [])

  // Показываем онбординг при первом входе
  useEffect(() => {
    if (appMode === 'app' && userId) {
      const key = `finik_onboarded_${userId}`
      if (!localStorage.getItem(key)) {
        setShowOnboarding(true)
      }
    }
  }, [appMode, userId])

  // Оплаты из Wallet приходят в облако, пока приложение открыто: подтягиваем свежие операции
  // при возврате в приложение и раз в 45 секунд. Несинхронизированные локальные правки сохраняются.
  useEffect(() => {
    if (appMode !== 'app' || !userId) return
    let stopped = false
    const sig = (list: Transaction[]) =>
      list.map(t => `${t.id}:${t.amount}:${t.categoryId}:${t.note ?? ''}:${t.accountId ?? ''}:${t.timestamp}`).sort().join('|')
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastLocalWrite.current < 15000) return
      const log = await loadWalletLog(50)
      const cloudTx = await cloudLoadTransactions(userId)
      if (stopped || cloudTx === null) return
      if (!log.error) setBankRows(log.rows)
      const q = getSyncQueue()
      const prev = txRef.current
      const merged = mergeWithQueue(cloudTx, prev, q.txUp, q.txDel)
      const next = autoCategorize(merged, rulesRef.current, catsRef.current, userId)
      if (sig(next) === sig(prev)) return
      saveTransactions(next)
      setTransactions(next)
    }
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    refresh()
    const timer = setInterval(refresh, 45000)
    return () => { stopped = true; document.removeEventListener('visibilitychange', onVisible); clearInterval(timer) }
  }, [appMode, userId])

  const loadForUser = async (uid: string, email: string) => {
    setSyncing(true)
    setUserId(uid)
    setUserEmail(email)

    const localPlans = getMonthlyPlans()
    const localTx = getTransactions()
    const localBalances = getOpeningBalances()
    const localCats = getStoredCategories()
    const localAccounts = getAccounts()
    const localTransfers = getTransfers()
    const localRecurring = getRecurring()
    const localRules = getMerchantRules()

    const [cloudPlans, cloudTx, cloudBalances, cloudCats, cloudAccounts, cloudTransfers, cloudRecurring, cloudRules] = await Promise.all([
      cloudLoadPlan(uid),
      cloudLoadTransactions(uid),
      cloudLoadBalances(uid),
      cloudLoadCategories(uid),
      cloudLoadAccounts(uid),
      cloudLoadTransfers(uid),
      cloudLoadRecurring(uid),
      cloudLoadMerchantRules(uid),
    ])

    // Изменения, которые не дошли до облака, имеют приоритет над облачными данными —
    // иначе расход, не успевший сохраниться на сервере, пропадал после обновления страницы.
    const q = getSyncQueue()
    const pending = (k: string) => q.misc.includes(k)

    const finalPlans = pending('plans') ? localPlans : (cloudPlans ?? localPlans)
    const finalTx = (cloudTx !== null && cloudTx.length > 0)
      ? mergeWithQueue(cloudTx, localTx, q.txUp, q.txDel)
      : localTx.length > 0
      ? (await cloudUploadAllTransactions(uid, localTx), localTx)
      : []
    const finalBalances = { ...(cloudBalances ?? localBalances) }
    for (const k of q.misc) {
      if (k.startsWith('bal:') && localBalances[k.slice(4)] !== undefined) finalBalances[k.slice(4)] = localBalances[k.slice(4)]
    }
    const finalCats = mergeWithDefaultCategories(pending('cats') ? localCats : (cloudCats ?? localCats))
    const finalAccounts = pending('accounts') ? localAccounts : (cloudAccounts ?? localAccounts)
    const finalTransfers = cloudTransfers !== null
      ? mergeWithQueue(cloudTransfers, localTransfers, q.trUp, q.trDel)
      : localTransfers
    const finalRecurring = pending('recurring') ? localRecurring : (cloudRecurring ?? localRecurring)
    const finalRules = pending('rules') ? localRules : (cloudRules ?? localRules)

    if (!cloudPlans && Object.keys(localPlans).length > 0) await cloudSavePlan(uid, localPlans)
    if (!cloudCats || finalCats.length !== cloudCats.length) await cloudSaveCategories(uid, finalCats)
    if (!cloudAccounts) await cloudSaveAccounts(uid, finalAccounts)
    if (!cloudRecurring) await cloudSaveRecurring(uid, finalRecurring)
    if (!cloudRules && localRules.length > 0) await cloudSaveMerchantRules(uid, localRules)

    // Повторно отправляем то, что не дошло в прошлый раз
    void (async () => {
      for (const id of q.txUp) {
        const t = finalTx.find(x => x.id === id)
        if (t && await cloudSaveTransaction(uid, t)) queueRemove('txUp', id)
      }
      for (const id of q.txDel) if (await cloudDeleteTransaction(uid, id)) queueRemove('txDel', id)
      for (const id of q.trUp) {
        const t = finalTransfers.find(x => x.id === id)
        if (t && await cloudSaveTransfer(uid, t)) queueRemove('trUp', id)
      }
      for (const id of q.trDel) if (await cloudDeleteTransfer(uid, id)) queueRemove('trDel', id)
      if (pending('plans') && await cloudSavePlan(uid, finalPlans)) queueRemove('misc', 'plans')
      if (pending('cats') && await cloudSaveCategories(uid, finalCats)) queueRemove('misc', 'cats')
      if (pending('recurring') && await cloudSaveRecurring(uid, finalRecurring)) queueRemove('misc', 'recurring')
      if (pending('rules') && await cloudSaveMerchantRules(uid, finalRules)) queueRemove('misc', 'rules')
      if (pending('accounts') && await cloudSaveAccounts(uid, finalAccounts)) queueRemove('misc', 'accounts')
      for (const k of q.misc) {
        if (k.startsWith('bal:') && finalBalances[k.slice(4)] !== undefined && await cloudSaveBalance(uid, k.slice(4), finalBalances[k.slice(4)])) queueRemove('misc', k)
      }
    })()

    setMonthlyPlans(finalPlans)
    const categorizedTx = autoCategorize(finalTx, finalRules, finalCats, uid)
    setTransactions(categorizedTx)
    setMerchantRules(finalRules)
    saveMerchantRules(finalRules)
    setOpeningBalances(finalBalances)
    setCategories(finalCats)
    setAccounts(finalAccounts)
    setTransfers(finalTransfers)
    setRecurring(finalRecurring)

    saveMonthlyPlans(finalPlans)
    saveTransactions(categorizedTx)
    saveOpeningBalances(finalBalances)
    saveStoredCategories(finalCats)
    saveAccounts(finalAccounts)
    saveTransfers(finalTransfers)
    saveRecurring(finalRecurring)

    setSyncing(false)
    setAppMode('app')
  }

  const handleAuthenticated = useCallback(async (uid: string, email: string) => {
    await loadForUser(uid, email)
  }, [])

  const handleSkip = useCallback(() => {
    setMonthlyPlans(getMonthlyPlans())
    setTransactions(getTransactions())
    setOpeningBalances(getOpeningBalances())
    setCategories(getStoredCategories())
    setAccounts(getAccounts())
    setTransfers(getTransfers())
    setRecurring(getRecurring())
    setMerchantRules(getMerchantRules())
    setAppMode('app')
  }, [])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    setUserId(null)
    setUserEmail(null)
    setAppMode('auth')
  }

  const handlePlansChange = useCallback(async (plans: MonthlyPlans) => {
    setMonthlyPlans(plans)
    saveMonthlyPlans(plans)
    if (userId) {
      queueAdd('misc', 'plans')
      if (await cloudSavePlan(userId, plans)) queueRemove('misc', 'plans')
    }
  }, [userId])

  const handleCategoriesChange = useCallback(async (cats: Category[]) => {
    setCategories(cats)
    saveStoredCategories(cats)
    if (userId) {
      queueAdd('misc', 'cats')
      if (await cloudSaveCategories(userId, cats)) queueRemove('misc', 'cats')
    }
  }, [userId])

  const handleAddTransaction = useCallback(
    async (transaction: Transaction) => {
      lastLocalWrite.current = Date.now()
      const updated = [...transactions, transaction]
      setTransactions(updated)
      saveTransactions(updated)
      if (userId) {
        queueAdd('txUp', transaction.id)
        cloudSaveTransaction(userId, transaction).then(ok => { if (ok) queueRemove('txUp', transaction.id) })
      }
      setLastAction({ type: 'transaction', id: transaction.id })

      const currentPlan = monthlyPlans[monthKey(currentYear, currentMonth)]?.amounts || {}
      const expenseCat = categories.filter(c => c.group !== 'income').find(c => c.id === transaction.categoryId)
      if (expenseCat && transaction.amount > 0) {
        const planned = currentPlan[transaction.categoryId] || 0
        if (planned > 0) {
          const actual = updated
            .filter(t => {
              const d = new Date(t.timestamp)
              return d.getFullYear() === currentYear && d.getMonth() === currentMonth && t.categoryId === transaction.categoryId
            })
            .reduce((sum, t) => sum + t.amount, 0)
          if (actual > planned) {
            setNotifications(prev => [
              ...prev,
              {
                id: `${Date.now()}-${Math.random()}`,
                message: `Превышение на ${(actual - planned).toLocaleString('ru-RU')} ₸`,
                categoryName: expenseCat.name,
              },
            ])
          }
        }
      }
    },
    [transactions, monthlyPlans, currentYear, currentMonth, userId, categories],
  )

  const handleDeleteTransaction = useCallback(async (id: string) => {
    lastLocalWrite.current = Date.now()
    const updated = transactions.filter(t => t.id !== id)
    setTransactions(updated)
    saveTransactions(updated)
    if (userId) {
      queueAdd('txDel', id)
      cloudDeleteTransaction(userId, id).then(ok => { if (ok) queueRemove('txDel', id) })
    }
  }, [transactions, userId])

  const handleEditTransaction = useCallback(async (tx: Transaction) => {
    lastLocalWrite.current = Date.now()
    const prev = transactions.find(t => t.id === tx.id)
    let updated = transactions.map(t => t.id === tx.id ? tx : t)

    // Запоминаем магазин, если автоматическую оплату/поступление отнесли к реальной категории
    // (в том числе исправили ранее запомненную): остальные такие же неразобранные разнесутся сразу.
    const isAuto = /^[wn]-/.test(tx.id)
    const toReal = tx.categoryId !== UNSORTED_CATEGORY_ID && tx.categoryId !== UNSORTED_INCOME_CATEGORY_ID
    if (prev && isAuto && toReal && prev.categoryId !== tx.categoryId && tx.note) {
      const cat = categories.find(c => c.id === tx.categoryId)
      if (cat) {
        const kind: RuleKind = cat.group === 'income' ? 'income' : 'expense'
        const rules = learnRule(merchantRules, tx.note, tx.categoryId, kind)
        if (rules !== merchantRules) {
          persistRules(rules)
          updated = autoCategorize(updated, rules, categories, userId)
        }
      }
    }

    setTransactions(updated)
    saveTransactions(updated)
    if (userId) {
      queueAdd('txUp', tx.id)
      cloudUpdateTransaction(userId, tx).then(ok => { if (ok) queueRemove('txUp', tx.id) })
    }
  }, [transactions, userId, categories, merchantRules])

  const handleAddTransfer = useCallback(async (t: Transfer) => {
    const updated = [...transfers, t]
    setTransfers(updated)
    saveTransfers(updated)
    if (userId) {
      queueAdd('trUp', t.id)
      cloudSaveTransfer(userId, t).then(ok => { if (ok) queueRemove('trUp', t.id) })
    }
    setLastAction({ type: 'transfer', id: t.id })
  }, [transfers, userId])

  const handleDeleteTransfer = useCallback(async (id: string) => {
    const updated = transfers.filter(t => t.id !== id)
    setTransfers(updated)
    saveTransfers(updated)
    if (userId) {
      queueAdd('trDel', id)
      cloudDeleteTransfer(userId, id).then(ok => { if (ok) queueRemove('trDel', id) })
    }
  }, [transfers, userId])

  // Отменяет последнее добавленное действие (расход/доход/перевод),
  // возвращая деньги на исходный счёт
  const handleUndo = useCallback(() => {
    if (!lastAction) return
    if (lastAction.type === 'transaction') handleDeleteTransaction(lastAction.id)
    else handleDeleteTransfer(lastAction.id)
    setLastAction(null)
  }, [lastAction, handleDeleteTransaction, handleDeleteTransfer])

  const handleSaveRecurring = useCallback(async (r: RecurringPayment[]) => {
    setRecurring(r)
    saveRecurring(r)
    if (userId) {
      queueAdd('misc', 'recurring')
      if (await cloudSaveRecurring(userId, r)) queueRemove('misc', 'recurring')
    }
  }, [userId])

  const handleSetOpeningBalance = useCallback(
    async (amount: number) => {
      const key = monthKey(currentYear, currentMonth)
      const updated = { ...openingBalances, [key]: amount }
      setOpeningBalances(updated)
      saveOpeningBalances(updated)
      if (userId) {
        queueAdd('misc', `bal:${key}`)
        cloudSaveBalance(userId, key, amount).then(ok => { if (ok) queueRemove('misc', `bal:${key}`) })
      }
    },
    [openingBalances, currentYear, currentMonth, userId],
  )

  // Общий остаток (по всем счетам вместе — карта + наличные + депозит),
  // перенесённый на начало месяца. Показывается в шапке ("Начальный/Конечный остаток")
  // и может быть скорректирован вручную через ✏️ — как и раньше.
  const getOpeningBalance = (year: number, month: number): number => {
    const key = monthKey(year, month)
    if (openingBalances[key] !== undefined) return openingBalances[key]
    if (month === 0 && year === now.getFullYear()) return 0
    const prevMonth = month === 0 ? 11 : month - 1
    const prevYear = month === 0 ? year - 1 : year
    const prevOpening = getOpeningBalance(prevYear, prevMonth)
    const prevTx = transactions.filter(t => {
      const d = new Date(t.timestamp)
      return d.getFullYear() === prevYear && d.getMonth() === prevMonth
    })
    const incomeIds = new Set(categories.filter(c => c.group === 'income').map(c => c.id))
    const expenseIds = new Set(categories.filter(c => c.group !== 'income').map(c => c.id))
    const prevIncome = prevTx.filter(t => incomeIds.has(t.categoryId)).reduce((s, t) => s + t.amount, 0)
    const prevExpense = prevTx.filter(t => expenseIds.has(t.categoryId)).reduce((s, t) => s + t.amount, 0)
    // Категория "Депозит" списывается как расход с одного счёта, но сумма никуда не уходит —
    // она зачисляется на счёт "Депозит". Для общего остатка (сумма по всем счетам) это
    // внутреннее перемещение денег, а не реальный расход — иначе он вычитался бы дважды
    // (см. такую же логику в getAccountOpeningBalance и MonthView.getAccountBalance).
    const prevDepositTopUps = prevTx
      .filter(t => t.categoryId === DEPOSIT_TOPUP_CATEGORY_ID && t.accountId !== DEPOSIT_ACCOUNT_ID)
      .reduce((s, t) => s + t.amount, 0) // «Вычесть» (сумма с минусом) уменьшает депозит
    return prevOpening + prevIncome - prevExpense + prevDepositTopUps
  }

  // Остаток конкретного счёта на начало месяца для плиток "Счета".
  // Депозит и наличные считаются полностью независимо от карты — своей историей операций,
  // не сбрасываясь каждый месяц. Карта — остаточная величина: общий остаток (шапка,
  // который можно скорректировать вручную через ✏️) минус то, что накопили другие счета.
  // Поэтому правка "Начального остатка" в шапке меняет именно карту, а депозит не трогает.
  const getAccountOpeningBalance = (accountId: string, year: number, month: number): number => {
    const isDefault = accountId === accounts[0]?.id
    if (isDefault) {
      const othersTotal = accounts
        .filter(a => a.id !== accountId)
        .reduce((sum, a) => sum + getAccountOpeningBalance(a.id, year, month), 0)
      return getOpeningBalance(year, month) - othersTotal
    }
    const acc = accounts.find(a => a.id === accountId)
    if (acc?.since) {
      // Добавленная карта: до месяца добавления её нет, в этом месяце задан начальный остаток
      const [sy, sm] = acc.since.split('-').map(Number)
      const cur = year * 12 + month, start = sy * 12 + sm
      if (cur < start) return 0
      if (cur === start) return acc.initialBalance || 0
    } else {
      if (year < now.getFullYear()) return 0 // раньше уходило в бесконечную рекурсию при просмотре прошлых лет
      if (month === 0 && year === now.getFullYear()) return acc?.initialBalance || 0
    }
    const prevMonth = month === 0 ? 11 : month - 1
    const prevYear = month === 0 ? year - 1 : year
    const prevOpening = getAccountOpeningBalance(accountId, prevYear, prevMonth)
    const prevTx = transactions.filter(t => {
      const d = new Date(t.timestamp)
      return d.getFullYear() === prevYear && d.getMonth() === prevMonth && t.accountId === accountId
    })
    const incomeIds = new Set(categories.filter(c => c.group === 'income').map(c => c.id))
    const expenseIds = new Set(categories.filter(c => c.group !== 'income').map(c => c.id))
    const prevIncome = prevTx.filter(t => incomeIds.has(t.categoryId)).reduce((s, t) => s + t.amount, 0)
    const prevExpense = prevTx.filter(t => expenseIds.has(t.categoryId)).reduce((s, t) => s + t.amount, 0)
    const prevTransfers = transfers.filter(t => {
      const d = new Date(t.timestamp)
      return d.getFullYear() === prevYear && d.getMonth() === prevMonth
    })
    const transfersIn = prevTransfers.filter(t => t.toAccountId === accountId).reduce((s, t) => s + t.amount, 0)
    const transfersOut = prevTransfers.filter(t => t.fromAccountId === accountId).reduce((s, t) => s + t.amount, 0)
    // Категория "Депозит" списывается со своего счёта как обычный расход, но сумма
    // также переносится на счёт "Депозит" — см. такую же логику в MonthView.getAccountBalance
    const depositTopUpsCredit = accountId === DEPOSIT_ACCOUNT_ID
      ? transactions
          .filter(t => {
            const d = new Date(t.timestamp)
            return d.getFullYear() === prevYear && d.getMonth() === prevMonth
              && t.categoryId === DEPOSIT_TOPUP_CATEGORY_ID && t.accountId !== DEPOSIT_ACCOUNT_ID
          })
          .reduce((s, t) => s + t.amount, 0) // «Вычесть» (сумма с минусом) уменьшает депозит
      : 0
    return prevOpening + prevIncome - prevExpense + transfersIn - transfersOut + depositTopUpsCredit
  }

  // Как плановые суммы месяца меняют общий остаток (сумма по всем счетам). Пополнение
  // депозита — расход только на бумаге: деньги остаются в общей сумме, поэтому не вычитаем.
  const getPlannedNet = (year: number, month: number): number => {
    const amounts = monthlyPlans[monthKey(year, month)]?.amounts || {}
    let net = 0
    for (const c of categories) {
      const v = amounts[c.id] || 0
      if (c.group === 'income') net += v
      else if (c.id !== DEPOSIT_TOPUP_CATEGORY_ID) net -= v
    }
    return net
  }

  // Остаток на начало месяца для вкладки "План" — свой у плана, фактические месяцы он не меняет.
  // Автоматическое значение: для текущего и прошлых месяцев года — фактический перенос (только
  // читаем), для будущих — прогноз: плановый конец предыдущего месяца плана. Свою ручную правку
  // этого месяца (monthlyPlans[...].opening) здесь не учитываем — её подставляет сама вкладка.
  // Для прошлых лет null: getOpeningBalance там не имеет базового случая (бесконечная рекурсия).
  const getAutoPlannedOpening = (year: number, month: number): number | null => {
    const nowYear = now.getFullYear()
    if (year < nowYear) return null
    if (year === nowYear && month <= now.getMonth()) return getOpeningBalance(year, month)
    const prevM = month === 0 ? 11 : month - 1
    const prevY = month === 0 ? year - 1 : year
    const prevOpening = getPlannedOpening(prevY, prevM)
    return prevOpening === null ? null : prevOpening + getPlannedNet(prevY, prevM)
  }

  // С учётом ручного начального остатка плана этого месяца
  const getPlannedOpening = (year: number, month: number): number | null => {
    const auto = getAutoPlannedOpening(year, month)
    if (auto === null) return null
    return monthlyPlans[monthKey(year, month)]?.opening ?? auto
  }

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1) }
    else setCurrentMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1) }
    else setCurrentMonth(m => m + 1)
  }

  if (appMode === 'checking') {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col items-center justify-center gap-3">
        <div className="animate-pulse"><IconTile name="wallet" tone="green" size="lg" /></div>
        <div className="text-gray-500 text-sm">Загрузка...</div>
      </div>
    )
  }

  if (appMode === 'auth') {
    return <AuthModal onAuthenticated={handleAuthenticated} onSkip={handleSkip} />
  }

  const currentOpeningBalance = getOpeningBalance(currentYear, currentMonth)
  const currentPlan = monthlyPlans[monthKey(currentYear, currentMonth)]?.amounts || {}
  const accountOpeningBalances = Object.fromEntries(
    accounts.map(a => [a.id, getAccountOpeningBalance(a.id, currentYear, currentMonth)]),
  )
  // Остатки по счетам и итог на конец выбранного месяца — для закреплённой полосы в шапке
  const accountBalances = Object.fromEntries(
    accounts.map(a => [a.id, computeAccountBalance({
      accountId: a.id, accounts, categories, transactions, transfers,
      year: currentYear, month: currentMonth, startBalance: accountOpeningBalances[a.id] ?? 0,
    })]),
  )
  const totalClosing = accounts.reduce((sum, a) => sum + (accountBalances[a.id] ?? 0), 0)

  // Доходы/расходы по каждому счёту за выбранный месяц — для карточек счетов
  const accountFlows = Object.fromEntries(
    accounts.map(a => [a.id, computeAccountFlows({ accountId: a.id, accounts, categories, transactions, year: currentYear, month: currentMonth })]),
  )

  // Сверка с банком — только для текущего месяца
  const today = new Date()
  const foundMismatches = userId && currentYear === today.getFullYear() && currentMonth === today.getMonth()
    ? findBankMismatches({ rows: bankRows, accounts, categories, transactions, transfers, balances: accountBalances })
    : {}
  const bankMismatches = Object.fromEntries(Object.entries(foundMismatches).filter(([id, m]) => m.at > (hiddenMismatches[id] || 0)))
  const hideMismatch = (accountId: string) => {
    const found = foundMismatches[accountId]
    if (!found) return
    const next = { ...hiddenMismatches, [accountId]: found.at }
    setHiddenMismatches(next)
    try { localStorage.setItem('cashflow_hidden_mismatches', JSON.stringify(next)) } catch {}
  }

  // Время операции в выбранном месяце (день и время — текущие)
  const timestampInSelectedMonth = () => {
    const n = new Date()
    const day = Math.min(n.getDate(), new Date(currentYear, currentMonth + 1, 0).getDate())
    return new Date(currentYear, currentMonth, day, n.getHours(), n.getMinutes(), n.getSeconds(), n.getMilliseconds()).getTime()
  }

  const commitAccounts = (next: Account[]) => {
    setAccounts(next)
    saveAccounts(next)
    if (userId) {
      queueAdd('misc', 'accounts')
      cloudSaveAccounts(userId, next).then(ok => { if (ok) queueRemove('misc', 'accounts') })
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100

  // Остаток счёта задаёт пользователь, остальные счета при этом не двигаются: итог всегда равен сумме счетов.
  // Основная карта считается как «итог минус остальные», поэтому вместе с остатком другого счёта мы
  // сдвигаем итог месяца на ту же разницу — тогда основная карта остаётся ровно такой, как была.
  // Новая карта «живёт» с выбранного месяца.
  const handleAddAccount = (d: AccountFormData) => {
    const balance = round2(d.balance ?? 0)
    const acc: Account = {
      id: newAccountId(), name: d.name, icon: d.icon, initialBalance: balance,
      bank: d.bank || undefined, savings: d.savings, since: monthKey(currentYear, currentMonth),
    }
    commitAccounts([...accounts, acc])
    if (balance !== 0) handleSetOpeningBalance(round2(currentOpeningBalance + balance))
  }

  const handleUpdateAccount = (id: string, d: AccountFormData) => {
    const old = accounts.find(a => a.id === id)
    if (!old) return
    const isMain = id === accounts[0]?.id
    const delta = d.balance === null ? 0 : round2(d.balance - (accountBalances[id] ?? 0))
    // Остаток линейно зависит от начального: у обычных счетов сдвигаем начальный остаток на разницу.
    // Основная карта своего начального остатка не имеет — она двигается вместе с итогом.
    const initial = isMain ? old.initialBalance : round2(old.initialBalance + delta)
    commitAccounts(accounts.map(a => a.id === id
      ? { ...a, name: d.name, icon: d.icon, bank: d.bank || undefined, savings: d.savings, initialBalance: initial }
      : a))
    if (delta !== 0) handleSetOpeningBalance(round2(currentOpeningBalance + delta))
  }

  // Возвращает причину отказа или null, если счёт удалён
  const handleDeleteAccount = (id: string): string | null => {
    if (id === accounts[0]?.id) return 'Основную карту удалить нельзя.'
    if (id === DEPOSIT_ACCOUNT_ID) return 'Депозит нужен для категории «Депозит»: его можно переименовать, но не удалить.'
    const used = transactions.some(t => t.accountId === id)
      || transfers.some(t => t.fromAccountId === id || t.toAccountId === id)
      || recurring.some(r => r.accountId === id)
    if (used) return 'По этому счёту есть операции, поэтому удалить его нельзя. Его можно переименовать или отметить как «Накопления», чтобы убрать из верхней полосы.'
    if (Math.abs(accountBalances[id] ?? 0) >= 0.005) return 'У счёта ненулевой остаток. Сначала переведите деньги на другой счёт или обнулите остаток, потом удаляйте.'
    commitAccounts(accounts.filter(a => a.id !== id))
    return null
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-white flex flex-col">
      {/* Header */}
      <header className="bg-gray-100 dark:bg-gray-900/95 border-b border-gray-200 dark:border-gray-800 backdrop-blur-sm sticky top-0 z-20">
        {/* Три колонки равной ширины по краям — название всегда ровно по середине */}
        <div className="max-w-lg mx-auto px-4 py-2.5 grid grid-cols-[2.25rem_1fr_2.25rem] items-center gap-2">
          <button
            onClick={() => setShowMenu(true)}
            aria-label="Открыть меню"
            className="w-9 h-9 -ml-1 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700 flex items-center justify-center text-xl"
          >☰</button>
          <div className={`${titleFont.className} text-center leading-tight`}>
            <div className="text-gray-900 dark:text-white font-extrabold text-[22px]">Финик</div>
            <div className="text-gray-500 text-sm font-semibold">
              {TABS.find(t => t.key === activeTab)?.label}
              {syncing && <span className="text-xs text-blue-400 animate-pulse ml-1.5">↑ синхр.</span>}
            </div>
          </div>
          <div className="flex justify-end">
            {lastAction && (
              <button
                onClick={handleUndo}
                title="Отменить последнее действие"
                className="w-9 h-9 rounded-full bg-gray-300 dark:bg-gray-700 hover:bg-yellow-800/50 text-gray-700 dark:text-gray-300 hover:text-yellow-300 flex items-center justify-center text-sm transition-colors"
              >
                <Glyph name="undo" className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {!userId && (
          <div
            onClick={() => setAppMode('auth')}
            className="max-w-lg mx-auto px-4 py-1.5 bg-blue-900/20 border-t border-blue-800/30 text-center cursor-pointer hover:bg-blue-900/30 transition-colors"
          >
            <span className="text-blue-400 text-xs"><Glyph name="cloud" className="w-4 h-4 inline-block align-[-3px] mr-1" />Войдите для синхронизации между устройствами →</span>
          </div>
        )}

        {/* Закреплённые остатки — видны при прокрутке во вкладках План / Месяц */}
        {activeTab !== 'history' && (
          <BalancesBar accounts={accounts} balances={accountBalances} opening={currentOpeningBalance} closing={totalClosing} mismatches={bankMismatches} onHideMismatch={hideMismatch} onOpenAccounts={() => setShowAccounts(true)} />
        )}
      </header>

      {/* Content */}
      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-4 pb-28">
        <InstallHint />
        {activeTab === 'fact' && (
          <FactView
            year={currentYear}
            month={currentMonth}
            annualPlan={currentPlan}
            transactions={transactions}
            categories={categories}
            accounts={accounts}
            recurring={recurring}
            onAddTransaction={handleAddTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onEditTransaction={handleEditTransaction}
            onSaveRecurring={handleSaveRecurring}
            onTransfer={() => setShowTransfer(true)}
            onPrevMonth={prevMonth}
            onNextMonth={nextMonth}
          />
        )}
        {activeTab === 'plan' && (
          <AnnualPlanView
            monthlyPlans={monthlyPlans}
            transactions={transactions}
            currentYear={currentYear}
            currentMonth={currentMonth}
            categories={categories}
            getAutoOpening={getAutoPlannedOpening}
            onChange={handlePlansChange}
            onCategoriesChange={handleCategoriesChange}
          />
        )}
        {activeTab === 'history' && (
          <HistoryView monthlyPlans={monthlyPlans} transactions={transactions} categories={categories} />
        )}
      </main>

      {showAccounts && (
        <AccountsModal
          accounts={accounts}
          balances={accountBalances}
          flows={accountFlows}
          monthLabel={`${MONTHS_RU[currentMonth]} ${currentYear}`}
          mismatches={bankMismatches}
          onHideMismatch={hideMismatch}
          opening={currentOpeningBalance}
          onSetOpening={handleSetOpeningBalance}
          onTransfer={() => setShowTransfer(true)}
          onAdd={handleAddAccount}
          onUpdate={handleUpdateAccount}
          onDelete={handleDeleteAccount}
          onClose={() => setShowAccounts(false)}
        />
      )}

      {/* Быстрый расход: круглая кнопка внизу справа */}
      {activeTab === 'fact' && (
        <button
          onClick={() => setShowQuickAdd(true)}
          aria-label="Добавить расход или доход"
          className="fixed z-30 right-4 w-16 h-16 rounded-full text-white shadow-lg shadow-black/30 flex items-center justify-center active:scale-95 transition-transform"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 20px)', backgroundColor: '#0b6b4f' }}
        >
          <Glyph name="plus" className="w-8 h-8" strokeWidth={2.2} />
        </button>
      )}

      {showQuickAdd && (
        <QuickAddModal
          categories={categories}
          accounts={accounts}
          transactions={transactions}
          onSave={d => {
            handleAddTransaction({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, ...d, timestamp: timestampInSelectedMonth() })
            setShowQuickAdd(false)
          }}
          onClose={() => setShowQuickAdd(false)}
        />
      )}

      {showTransfer && (
        <TransferModal
          accounts={accounts}
          onSave={t => {
            handleAddTransfer({ ...t, timestamp: timestampInSelectedMonth() })
            setShowTransfer(false)
          }}
          onClose={() => setShowTransfer(false)}
        />
      )}

      {showMenu && (
        <SideMenu
          sections={TABS.map(t => ({ icon: t.icon, tone: 'green', label: t.label, active: activeTab === t.key, onClick: () => setActiveTab(t.key) }))}
          actions={[
            { icon: 'wallet', tone: 'blue', label: 'Счета и остатки', onClick: () => setShowAccounts(true) },
            { icon: 'bolt', tone: 'amber', label: 'Автоматизация', onClick: () => setShowAutomation(true) },
            { icon: isLight ? 'theme' : 'sun', tone: 'purple', label: isLight ? 'Тёмная тема' : 'Светлая тема', onClick: toggleTheme },
            userId
              ? { icon: 'logout', tone: 'red', label: 'Выйти из аккаунта', onClick: () => { if (window.confirm(`Выйти из аккаунта ${userEmail ?? ''}?`)) handleSignOut() } }
              : { icon: 'cloud', tone: 'green', label: 'Войти для синхронизации', onClick: () => setAppMode('auth') },
          ]}
          onClose={() => setShowMenu(false)}
        />
      )}

      {showAutomation && (
        <AutomationModal
          userId={userId}
          rules={merchantRules}
          categories={categories}
          onDeleteRule={(key, kind) => persistRules(merchantRules.filter(r => !(r.key === key && r.kind === kind)))}
          onClose={() => setShowAutomation(false)}
        />
      )}

      {/* Onboarding */}
      {showOnboarding && (
        <OnboardingModal onDone={() => {
          localStorage.setItem(`finik_onboarded_${userId}`, '1')
          setShowOnboarding(false)
        }} />
      )}

      {/* Notifications */}
      <div className="fixed bottom-24 right-4 z-50 flex flex-col gap-2 max-w-xs">
        {notifications.map(n => (
          <NotificationToast
            key={n.id}
            notification={n}
            onDismiss={id => setNotifications(prev => prev.filter(x => x.id !== id))}
          />
        ))}
      </div>
    </div>
  )
}
