// Линейные значки в мягких цветных квадратах. В данных категорий и счетов по-прежнему хранится эмодзи —
// здесь он только превращается в рисунок, поэтому ничего в базе менять не нужно.
// Цвета квадратов (.tile-*) заданы в globals.css для обеих тем.

const P: Record<string, string> = {
  briefcase: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',
  laptop: 'M5 6h14v9H5z M3 19h18',
  chart: 'M4 20h16 M5 15l4-4 4 3 6-7 M15 7h4v4',
  gift: 'M4 11h16v9H4z M3 8h18v3H3z M12 8v12 M12 8c-1-4-6-4-5-1 .5 1 2.5 1 5 1z M12 8c1-4 6-4 5-1-.5 1-2.5 1-5 1z',
  home: 'M4 11l8-7 8 7 M6 10v10h12V10 M10 20v-5h4v5',
  cash: 'M3 7h18v10H3z M12 14a2 2 0 100-4 2 2 0 000 4z M6 10v.01 M18 14v.01',
  inbox: 'M4 13l3-8h10l3 8v6H4z M4 13h5l1 2h4l1-2h5',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  bank: 'M3 9l9-5 9 5z M5 10v7 M9.5 10v7 M14.5 10v7 M19 10v7 M3 20h18',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z M9 12l2 2 4-4',
  phone: 'M7 3h10v18H7z M11 18h2',
  wifi: 'M3 9c5-5 13-5 18 0 M6 12.5c3.5-3.5 8.5-3.5 12 0 M9 16c1.800-1.800 4.200-1.800 6 0 M12 19.500v.01',
  piggy: 'M5 12c0-3 3-5 7-5 2 0 3 .3 4 1l3-1v4l2 1v3h-2l-2 2v2h-3v-2h-4v2H7v-3c-1.300-1-2-2.500-2-4z M15 11v.01 M5 11c-2 0-2-2-1-3',
  cart: 'M3 4h2l2.5 11h10l2.500-8H6 M9 20v.01 M17 20v.01',
  food: 'M7 3v18 M4.500 3v5a2.500 2.500 0 005 0V3 M17 3c-2 1-3 4-3 8h3v10',
  car: 'M4 16v-4l2-5h12l2 5v4z M4 12h16 M7 16v3 M17 16v3 M7.500 14v.01 M16.500 14v.01',
  bus: 'M5 4h14v13H5z M5 11h14 M8 17v3 M16 17v3 M8 14v.01 M16 14v.01',
  pill: 'M10 20a4.500 4.500 0 01-6-6l8-8a4.500 4.500 0 016 6z M8 10l6 6',
  dumbbell: 'M6 7v10 M3 9v6 M18 7v10 M21 9v6 M6 12h12',
  scissors: 'M6 9a3 3 0 100-6 3 3 0 000 6z M6 21a3 3 0 100-6 3 3 0 000 6z M8 8l12 10 M8 16L20 6',
  shirt: 'M8 4L3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3c-1 3-7 3-8 0z',
  game: 'M7 7h10c3 0 5 3 4.500 7-.5 4-3 4-4.500 2l-2-2H9l-2 2c-1.500 2-4 2-4.500-2C2 10 4 7 7 7z M8 10v3 M6.500 11.500h3 M16 11v.01 M18 12.500v.01',
  book: 'M5 4h13v16H7a2 2 0 01-2-2z M5 18a2 2 0 012-2h11',
  child: 'M12 21a9 9 0 100-18 9 9 0 000 18z M9 10v.01 M15 10v.01 M8.500 14.500c2 2 5 2 7 0',
  plane: 'M21 3L3 11l7 3 3 7z M10 14l11-11',
  box: 'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10',
  wallet: 'M4 6h14v3 M4 6v13h16V9H6a2 2 0 01-2-3z M16 14v.01',
  card: 'M3 6h18v12H3z M3 10h18 M7 15h4',
  target: 'M12 21a9 9 0 100-18 9 9 0 000 18z M12 16a4 4 0 100-8 4 4 0 000 8z M12 12v.01',
  ticket: 'M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4z M14 7v10',
  store: 'M4 9l2-5h12l2 5c0 3-4 3-4 0 0 3-4 3-4 0 0 3-4 3-4 0 0 3-4 3-4 0z M5 12v8h14v-8',
  music: 'M9 18V5l10-2v13 M9 18a3 3 0 11-6 0 3 3 0 016 0z M19 16a3 3 0 11-6 0 3 3 0 016 0z',
  paw: 'M12 12c-3 0-6 4-5 6s3 1 5 1 4 1 5-1-2-6-5-6z M6 10v.01 M9 6v.01 M15 6v.01 M18 10v.01',
  leaf: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15z M5 19l8-8',
  coffee: 'M4 9h13v5a6 6 0 01-6 6h-1a6 6 0 01-6-6z M17 11h1a3 3 0 010 6h-1.500 M8 3v3 M12 3v3',
  film: 'M4 5h16v14H4z M8 5v14 M16 5v14 M4 9h4 M4 15h4 M16 9h4 M16 15h4',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
  ball: 'M12 21a9 9 0 100-18 9 9 0 000 18z M12 8l4 3-1.500 4.500h-5L8 11z M12 3v5 M16 11l4.500-1.500 M14.500 15.500L17 19 M9.500 15.500L7 19 M8 11L3.500 9.500',
  bottle: 'M9 3h6 M10 3v4c-2 1-3 2-3 4v10h10V11c0-2-1-3-3-4V3 M7 14h10',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z M19 17v4 M17 19h4',
  wrench: 'M15 4a5 5 0 00-5 7l-7 7 3 3 7-7a5 5 0 007-6l-3 3-3-1-1-3 3-3z',
  bulb: 'M9 17c0-3-3-4-3-8a6 6 0 0112 0c0 4-3 5-3 8z M9 20h6',
  gem: 'M7 4h10l4 5-9 11L3 9z M3 9h18 M9 9l3 11 3-11',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  plan: 'M7 4h10v17H7z M10 3h4v3h-4z M10 11h4 M10 15h4',
  history: 'M4 20h16 M7 20v-7 M12 20V5 M17 20v-10',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6z M12 2v3 M12 19v3 M4.200 7l2.600 1.500 M17.200 15.500l2.600 1.500 M4.200 17l2.600-1.500 M17.200 8.500L19.800 7',
  theme: 'M20 14A8.500 8.500 0 0110 4a8.500 8.500 0 1010 10z',
  logout: 'M10 4H5v16h5 M14 8l4 4-4 4 M18 12H9',
  cloud: 'M7 18a4 4 0 01-.5-8 6 6 0 0111.500 1.500A3.300 3.300 0 0117.500 18z',
  transfer: 'M4 8h15 M15 4l4 4-4 4 M20 16H5 M9 12l-4 4 4 4',
  plus: 'M12 5v14 M5 12h14',
  chevron: 'M9 6l6 6-6 6',
  edit: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3',
  trash: 'M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13 M10 11v6 M14 11v6',
  repeat: 'M5 11V9a3 3 0 013-3h11 M16 3l3 3-3 3 M19 13v2a3 3 0 01-3 3H5 M8 21l-3-3 3-3',
  alert: 'M12 4l9 16H3z M12 10v4 M12 17v.01',
  note: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h7',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M4 4l16 16',
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 010 12h-3',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 018 0v3',
}

export type GlyphName = keyof typeof P

export function Glyph({ name, className = 'w-5 h-5', strokeWidth = 1.8 }: { name: string; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name] || P.box} />
    </svg>
  )
}

// эмодзи → [рисунок, цвет]
const MAP: Record<string, [string, string]> = {
  '💼': ['briefcase', 'green'], '💻': ['laptop', 'blue'], '📈': ['chart', 'green'], '🎁': ['gift', 'pink'],
  '🏡': ['home', 'teal'], '💵': ['cash', 'green'], '📥': ['inbox', 'gray'], '🏠': ['home', 'orange'],
  '⚡': ['bolt', 'amber'], '🏦': ['bank', 'blue'], '🛡': ['shield', 'teal'], '📱': ['phone', 'purple'],
  '📡': ['wifi', 'blue'], '🐖': ['piggy', 'pink'], '🛒': ['cart', 'orange'], '🍕': ['food', 'red'],
  '🍔': ['food', 'orange'], '🚗': ['car', 'blue'], '🚌': ['bus', 'blue'], '💊': ['pill', 'red'],
  '🏋': ['dumbbell', 'purple'], '💇': ['scissors', 'pink'], '👕': ['shirt', 'teal'], '🎮': ['game', 'purple'],
  '📚': ['book', 'amber'], '👶': ['child', 'pink'], '✈': ['plane', 'blue'], '📦': ['box', 'gray'],
  '💰': ['wallet', 'green'], '💳': ['card', 'blue'], '🎯': ['target', 'red'], '🎪': ['ticket', 'orange'],
  '🏪': ['store', 'orange'], '🎸': ['music', 'purple'], '🐾': ['paw', 'amber'], '🌿': ['leaf', 'green'],
  '☕': ['coffee', 'amber'], '🎬': ['film', 'purple'], '🎭': ['ticket', 'purple'], '🏖': ['sun', 'amber'],
  '⚽': ['ball', 'green'], '🧴': ['bottle', 'teal'], '🧹': ['sparkle', 'teal'], '🔧': ['wrench', 'gray'],
  '💡': ['bulb', 'amber'], '💎': ['gem', 'teal'],
}

function lookup(emoji: string): [string, string] | undefined {
  return MAP[(emoji || '').replace(/️/g, '')]
}

// Значок без квадрата (для кнопок и цветных карт). Незнакомый эмодзи показываем как есть.
export function EmojiGlyph({ emoji, className = 'w-5 h-5' }: { emoji: string; className?: string }) {
  const hit = lookup(emoji)
  return hit ? <Glyph name={hit[0]} className={className} /> : <span aria-hidden="true">{emoji}</span>
}

const SIZES = {
  sm: ['w-8 h-8 rounded-lg text-base', 'w-4 h-4'],
  md: ['w-10 h-10 rounded-xl text-lg', 'w-5 h-5'],
  lg: ['w-12 h-12 rounded-2xl text-2xl', 'w-6 h-6'],
} as const

export function IconTile({ emoji, name, tone, size = 'md' }: { emoji?: string; name?: string; tone?: string; size?: keyof typeof SIZES }) {
  const hit = name ? undefined : lookup(emoji || '')
  const glyph = name || hit?.[0]
  const [box, icon] = SIZES[size]
  return (
    <span className={`${box} flex-shrink-0 flex items-center justify-center tile-${tone || hit?.[1] || 'gray'}`}>
      {glyph ? <Glyph name={glyph} className={icon} /> : <span aria-hidden="true">{emoji}</span>}
    </span>
  )
}
