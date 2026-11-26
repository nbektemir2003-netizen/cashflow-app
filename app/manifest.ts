import type { MetadataRoute } from 'next'

// Манифест PWA: делает сайт устанавливаемым на экран "Домой" как отдельное приложение
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Финик — Личные финансы',
    short_name: 'Финик',
    description: 'Личный финансовый учёт: планируй бюджет, отслеживай доходы и расходы.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#030712',
    theme_color: '#030712',
    lang: 'ru',
    categories: ['finance'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
