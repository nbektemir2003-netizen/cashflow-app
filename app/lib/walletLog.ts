import { supabase } from './supabase'

export interface WalletLogRow {
  id: number
  created_at: string
  source: string | null
  raw: string | null
  status: string | null
}

// Журнал приходящих событий (последние 50). error = 'NO_TABLE', если SQL ещё не обновлён.
export async function loadWalletLog(limit = 15): Promise<{ rows: WalletLogRow[]; error?: string }> {
  const { data, error } = await supabase
    .from('cashflow_api_log')
    .select('id, created_at, source, raw, status')
    .order('id', { ascending: false })
    .limit(limit)
  if (error) return { rows: [], error: /does not exist|schema cache|relation/i.test(error.message) ? 'NO_TABLE' : error.message }
  return { rows: (data || []) as WalletLogRow[] }
}
