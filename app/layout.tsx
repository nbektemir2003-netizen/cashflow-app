import type { Metadata, Viewport } from 'next'
import './globals.css'
import ServiceWorkerRegister from './components/ServiceWorkerRegister'

export const metadata: Metadata = {
  title: 'Финик — Личные финансы',
  description: 'Приложение для личного финансового учёта. Планируй бюджет, отслеживай доходы и расходы.',
  // Иконки берутся из app/icon.png и app/apple-icon.png, манифест — из app/manifest.ts
  appleWebApp: { capable: true, title: 'Финик', statusBarStyle: 'black' },
  // iOS иначе превращает суммы вроде "100 000" в ссылки-телефоны
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#030712',
}

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var theme = localStorage.getItem('theme');
    if (theme !== 'light') document.documentElement.classList.add('dark');
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-gray-50 dark:bg-gray-950 antialiased" suppressHydrationWarning>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
