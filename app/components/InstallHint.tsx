'use client'

import { useEffect, useState } from 'react'
import { IconTile } from './Icon'

const DISMISS_KEY = 'finik_install_dismissed'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function isIOSDevice(ua: string, platform: string, touchPoints: number): boolean {
  return /iphone|ipad|ipod/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1) // iPadOS маскируется под Mac
}

// Подсказка "Установить на экран Домой": кнопка в Chrome/Android, инструкция в Safari (iPhone/iPad).
// Не показывается, если приложение уже установлено или подсказку закрыли.
export default function InstallHint() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
    let dismissed = false
    try { dismissed = localStorage.getItem(DISMISS_KEY) === '1' } catch {}
    if (standalone || dismissed) return

    const isIOS = isIOSDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
    if (isIOS) { setIos(true); setHidden(false) }

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallPromptEvent)
      setHidden(false)
    }
    const onInstalled = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, '1') } catch {}
    setHidden(true)
  }

  const install = async () => {
    if (!prompt) return
    await prompt.prompt()
    const { outcome } = await prompt.userChoice
    if (outcome === 'accepted') setHidden(true)
    setPrompt(null)
  }

  if (hidden) return null
  return (
    <div className="mb-4 bg-blue-900/20 border border-blue-800/30 rounded-xl p-3 flex items-start gap-3">
      <IconTile name="phone" tone="blue" size="sm" />
      <div className="flex-1 min-w-0">
        <div className="text-gray-900 dark:text-white font-bold text-sm">Установить «Финик» на телефон</div>
        {ios ? (
          <div className="text-gray-600 dark:text-gray-400 text-xs mt-0.5 leading-relaxed">
            Нажмите «Поделиться» <span className="font-bold">⬆︎</span> внизу Safari и выберите «На экран “Домой”».
          </div>
        ) : (
          <div className="text-gray-600 dark:text-gray-400 text-xs mt-0.5">Откроется как обычное приложение, без адресной строки.</div>
        )}
        {prompt && (
          <button onClick={install} className="mt-2 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors">
            Установить
          </button>
        )}
      </div>
      <button onClick={dismiss} aria-label="Закрыть" className="text-gray-500 hover:text-gray-900 dark:hover:text-white w-6 h-6 flex items-center justify-center rounded-full">✕</button>
    </div>
  )
}
