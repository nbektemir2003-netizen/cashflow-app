// Разбор суммы, которую «Быстрые команды» отдают из Wallet. Формат зависит от региона и банка:
// "5 400,00 ₸", "₸5,400.00", "−1 234.50 KZT", "1.234.567,89" и т. п. Знак не важен — это всегда расход.
export function parseWalletAmount(input: unknown): number | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input !== 0 ? Math.round(Math.abs(input) * 100) / 100 : null
  }
  if (typeof input !== 'string') return null

  // Оставляем только цифры и разделители; пробелы (в т.ч. неразрывные), валюта и минус отбрасываются
  let s = input.replace(/[^\d.,]/g, '')
  if (!/\d/.test(s)) return null

  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma !== -1 && lastDot !== -1) {
    // Оба разделителя: десятичный тот, что правее; второй — разделитель тысяч
    const dec = lastComma > lastDot ? ',' : '.'
    const thousands = dec === ',' ? '.' : ','
    s = s.split(thousands).join('').replace(dec, '.')
  } else if (lastComma !== -1 || lastDot !== -1) {
    const sep = lastComma !== -1 ? ',' : '.'
    const parts = s.split(sep)
    const afterLast = parts[parts.length - 1]
    // Несколько одинаковых разделителей или ровно 3 цифры после — это тысячи ("1,234,567", "12,345")
    if (parts.length > 2 || afterLast.length === 3) s = parts.join('')
    else s = parts.join('.')
  }

  const n = parseFloat(s)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}
