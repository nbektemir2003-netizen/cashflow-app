'use client'

import { useEffect } from 'react'

// Регистрирует service worker только в боевой сборке (в dev он мешал бы обновлению кода)
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(err => console.error('[sw] не удалось зарегистрировать', err))
  }, [])
  return null
}
