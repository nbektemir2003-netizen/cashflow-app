-- Автоматизация расходов из Apple Wallet («Быстрые команды» → адрес приложения).
-- Выполните один раз в Supabase → SQL Editor.

create extension if not exists pgcrypto with schema extensions;

-- Ключи доступа: хранится только хеш, сам ключ виден пользователю один раз в приложении
create table if not exists cashflow_api_tokens (
  user_id uuid references auth.users(id) on delete cascade primary key,
  token_hash text not null,
  created_at timestamptz default now()
);

alter table cashflow_api_tokens enable row level security;
drop policy if exists "own token" on cashflow_api_tokens;
create policy "own token" on cashflow_api_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Принимает оплату по ключу и создаёт расход в категории "Неразобранные".
-- Вызывается серверным адресом приложения (/api/wallet) с публичным anon-ключом;
-- доступ к чужим данным невозможен: без верного ключа функция ничего не делает.
create or replace function add_wallet_transaction(
  p_token text,
  p_amount numeric,
  p_merchant text,
  p_ts bigint
) returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid;
  existing text;
  tx_id text;
  m text := nullif(left(coalesce(p_merchant, ''), 200), '');
begin
  select user_id into uid from cashflow_api_tokens
   where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if uid is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;

  -- Защита от двойного срабатывания команды: та же сумма и магазин в пределах 30 секунд
  select id into existing from cashflow_transactions
   where user_id = uid
     and category_id = 'unsorted'
     and amount = p_amount
     and coalesce(note, '') = coalesce(m, '')
     and abs(timestamp - p_ts) < 30000
   limit 1;
  if existing is not null then
    return existing;
  end if;

  tx_id := 'w-' || p_ts::text || '-' || substr(md5(random()::text), 1, 8);
  insert into cashflow_transactions (id, user_id, category_id, amount, timestamp, note, account_id)
  values (tx_id, uid, 'unsorted', p_amount, p_ts, m, null);
  return tx_id;
end;
$$;

revoke all on function add_wallet_transaction(text, numeric, text, bigint) from public;
grant execute on function add_wallet_transaction(text, numeric, text, bigint) to anon, authenticated;
