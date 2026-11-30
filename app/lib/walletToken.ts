import { supabase } from './supabase'

// Ключ для «Быстрых команд». В базе лежит только хеш (SHA-256), сам ключ показывается пользователю
// при создании и остаётся в памяти этого устройства, чтобы его можно было скопировать повторно.

const storageKey = (uid: string) => `finik_wallet_token_${uid}`

export function getStoredToken(uid: string): string | null {
  try { return localStorage.getItem(storageKey(uid)) } catch { return null }
}

export function generateToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return 'fk_' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('')
}

export const NO_TABLE = 'NO_TABLE'

// Создаёт (или перевыпускает — старый ключ перестаёт работать) ключ для пользователя
export async function createWalletToken(uid: string): Promise<{ token?: string; error?: string }> {
  const token = generateToken()
  const hash = await sha256Hex(token)
  const { error } = await supabase.from('cashflow_api_tokens').upsert({ user_id: uid, token_hash: hash })
  if (error) return { error: /does not exist|schema cache|relation/i.test(error.message) ? NO_TABLE : error.message }
  try { localStorage.setItem(storageKey(uid), token) } catch {}
  return { token }
}

// true/false — есть ли ключ в базе; null — не удалось узнать (например, не выполнен SQL)
export async function hasWalletToken(uid: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('cashflow_api_tokens').select('user_id').eq('user_id', uid).maybeSingle()
  if (error) return null
  return !!data
}
