// Service worker "Финика": позволяет открыть приложение без сети и ускоряет запуск.
// Запросы к Supabase и другим сайтам не трогаем — данные всегда идут напрямую.
const VERSION = 'finik-v1'
const STATIC_CACHE = `${VERSION}-static`
const PAGE_CACHE = `${VERSION}-pages`

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Страницы: сначала сеть (чтобы после деплоя сразу была новая версия), без сети — из кэша
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req)
        if (res.ok) {
          const cache = await caches.open(PAGE_CACHE)
          cache.put(req, res.clone())
        }
        return res
      } catch (err) {
        const cached = (await caches.match(req)) || (await caches.match('/'))
        if (cached) return cached
        throw err
      }
    })())
    return
  }

  // Файлы сборки Next имеют хеш в имени и не меняются — отдаём из кэша мгновенно
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE)
      const hit = await cache.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok) cache.put(req, res.clone())
      return res
    })())
  }
})
