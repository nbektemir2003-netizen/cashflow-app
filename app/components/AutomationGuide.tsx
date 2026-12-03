'use client'

// Инструкция по настройке «Команд» на iPhone в картинках: каждый шаг — маленький рисунок экрана,
// где подсвечено, что нажать. Слов минимум. Названия пунктов — как в русской версии iOS.
import { useState, ReactNode } from 'react'
import { Glyph, IconTile } from './Icon'

interface Props {
  hasKey: boolean // ключ виден на этом устройстве — значит, его можно скопировать
  copied: '' | 'token' | 'url'
  onCopyToken: () => void
  onCopyUrl: () => void
}

function Flow() {
  const item = (name: string, tone: string, label: string) => (
    <div className="flex flex-col items-center gap-1.5 w-20">
      <IconTile name={name} tone={tone} size="lg" />
      <span className="text-[11px] leading-tight text-center text-gray-600 dark:text-gray-400">{label}</span>
    </div>
  )
  const arrow = <Glyph name="chevron" className="w-5 h-5 text-gray-500 mb-5" />
  return (
    <div className="flex items-center justify-center gap-1">
      {item('card', 'blue', 'Вы платите')}{arrow}
      {item('bolt', 'purple', 'iPhone сообщает')}{arrow}
      {item('wallet', 'green', 'Расход в «Финике»')}
    </div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li>
      <div className="flex items-center gap-2 mb-1.5">
        <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold">{n}</span>
        <span className="text-gray-900 dark:text-white text-sm font-semibold">{title}</span>
      </div>
      <div className="ml-3 pl-5 border-l-2 border-gray-300 dark:border-gray-800">
        <div className="bg-gray-200 dark:bg-gray-800 rounded-xl p-2.5 space-y-1.5">{children}</div>
      </div>
    </li>
  )
}

// Строка «экрана iPhone». tap — то, что нужно нажать.
function Row({ left, right, tap }: { left: ReactNode; right?: ReactNode; tap?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] ${tap ? 'ring-2 ring-blue-500 bg-blue-900/30' : 'bg-gray-300 dark:bg-gray-700'}`}>
      <span className="min-w-0 flex items-center gap-2 text-gray-900 dark:text-white">{left}</span>
      <span className="flex items-center gap-1.5 text-right text-gray-600 dark:text-gray-400">{right}{tap && <Glyph name="chevron" className="w-4 h-4 rotate-180 text-blue-400" />}</span>
    </div>
  )
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_1fr] gap-1.5 items-stretch">
      <div className="rounded-lg bg-gray-300 dark:bg-gray-700 px-2 py-2 font-mono text-[12px] text-gray-900 dark:text-white flex items-center">{name}</div>
      <div className="rounded-lg bg-gray-300 dark:bg-gray-700 px-2 py-1.5 text-[12px] text-gray-900 dark:text-white flex items-center gap-1.5 flex-wrap">{children}</div>
    </div>
  )
}

// Синяя «таблетка» — так в «Командах» выглядит переменная.
function Var({ children }: { children: ReactNode }) {
  return <span className="inline-block rounded-md bg-blue-600 text-white px-1.5 py-0.5 text-[11px] font-medium">{children}</span>
}

function CopyButton({ onClick, done, label, disabled }: { onClick: () => void; done: boolean; label: string; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className="w-full py-2 rounded-lg bg-green-600 hover:bg-green-500 text-white text-xs font-bold disabled:opacity-40">
      {done ? '✓ Скопировано' : label}
    </button>
  )
}

export default function AutomationGuide({ hasKey, copied, onCopyToken, onCopyUrl }: Props) {
  const [method, setMethod] = useState<'wallet' | 'bank'>('wallet')
  const bank = method === 'bank'

  return (
    <div className="space-y-4">
      <Flow />

      <div className="grid grid-cols-2 gap-1 bg-gray-300 dark:bg-gray-800 rounded-xl p-1">
        {([['wallet', 'Apple Pay', 'приложить телефон'], ['bank', 'Уведомления', 'QR, карта, переводы']] as const).map(([k, label, hint]) => (
          <button key={k} onClick={() => setMethod(k)} aria-pressed={method === k}
            className={`py-2 rounded-lg ${method === k ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500'}`}>
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block text-[11px]">{hint}</span>
          </button>
        ))}
      </div>

      <div className="text-center text-xs text-gray-500"><Glyph name="phone" className="w-4 h-4 inline-block align-[-3px] mr-1" />Делается на iPhone, в приложении «Команды»{bank ? '. Для каждого банка отдельно.' : ', один раз.'}</div>

      <ol className="space-y-3">
        <Step n={1} title="Новая автоматизация">
          <Row left="Автоматизация" right="внизу экрана" tap />
          <Row left={<><Glyph name="plus" className="w-4 h-4" />Добавить</>} right="кнопка «+»" tap />
        </Step>

        <Step n={2} title={bank ? 'Когда пришло уведомление' : 'Когда оплатили картой'}>
          {bank ? (
            <>
              <Row left={<><Glyph name="inbox" className="w-4 h-4" />Уведомление</>} tap />
              <Row left={<><Glyph name="bank" className="w-4 h-4" />Приложение</>} right="Kaspi или Freedom" />
            </>
          ) : (
            <>
              <Row left={<><Glyph name="wallet" className="w-4 h-4" />Wallet</>} tap />
              <Row left={<><Glyph name="card" className="w-4 h-4" />Ваши карты</>} right="отметить ✓" />
            </>
          )}
        </Step>

        <Step n={3} title="Добавить действие">
          <Row left="Получить содержимое URL" tap />
          <CopyButton onClick={onCopyUrl} done={copied === 'url'} label="Копировать адрес → вставить в URL" />
          <Row left="Метод" right={<Var>POST</Var>} />
          <Row left="Тело запроса" right={<Var>JSON</Var>} />
        </Step>

        <Step n={4} title={bank ? 'Три поля (тип «Текст»)' : 'Четыре поля (тип «Текст»)'}>
          <Field name="token">ваш ключ</Field>
          {bank ? (
            <>
              <Field name="text"><Var>Ввод команды</Var></Field>
              <Field name="source">слово <b>kaspi</b> или <b>freedom</b></Field>
            </>
          ) : (
            <>
              <Field name="amount"><Var>Ввод команды</Var>→ Сумма</Field>
              <Field name="merchant"><Var>Ввод команды</Var>→ Продавец</Field>
              <Field name="card"><Var>Ввод команды</Var>→ Карта, пропуск и проездной</Field>
            </>
          )}
          <CopyButton onClick={onCopyToken} done={copied === 'token'} disabled={!hasKey} label={hasKey ? 'Копировать ключ → в поле token' : 'Сначала создайте ключ (выше)'} />
        </Step>

        <Step n={5} title="Сохранить">
          <Row left="Запускать немедленно" right={<span className="text-blue-400 font-bold">✓</span>} tap />
          <Row left="Уведомлять при запуске" right="выключить" />
          <Row left="Готово" right="вверху справа" tap />
        </Step>
      </ol>

      <div className="text-center text-xs text-gray-500">Не нашли пункт? Пришлите скриншот экрана.</div>
    </div>
  )
}
