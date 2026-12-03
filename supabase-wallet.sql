-- Автоматизация расходов: Apple Wallet и push-уведомления банков («Быстрые команды» → адрес приложения).
-- Выполните ЦЕЛИКОМ в Supabase → SQL Editor. Скрипт можно запускать повторно (безопасно).

create extension if not exists pgcrypto with schema extensions;

-- Ключи доступа: хранится только хеш, сам ключ виден пользователю при создании в приложении
create table if not exists cashflow_api_tokens (
  user_id uuid references auth.users(id) on delete cascade primary key,
  token_hash text not null,
  created_at timestamptz default now()
);
alter table cashflow_api_tokens enable row level security;
drop policy if exists "own token" on cashflow_api_tokens;
create policy "own token" on cashflow_api_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Журнал приходящих событий (последние 50): что прислала команда и что с этим сделало приложение
create table if not exists cashflow_api_log (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now(),
  source text,
  raw text,
  status text,
  tx_id text
);
create index if not exists cashflow_api_log_user_idx on cashflow_api_log (user_id, id desc);
alter table cashflow_api_log enable row level security;
drop policy if exists "own log read" on cashflow_api_log;
create policy "own log read" on cashflow_api_log for select using (auth.uid() = user_id);
drop policy if exists "own log delete" on cashflow_api_log;
create policy "own log delete" on cashflow_api_log for delete using (auth.uid() = user_id);

-- Запись в журнал по ключу. Возвращает false, если ключ неверный.
create or replace function log_wallet_event(
  p_token text, p_source text, p_raw text, p_status text, p_tx_id text
) returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare uid uuid;
begin
  select user_id into uid from cashflow_api_tokens
   where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if uid is null then return false; end if;
  insert into cashflow_api_log (user_id, source, raw, status, tx_id)
  values (uid, left(p_source, 30), left(p_raw, 1000), left(p_status, 200), p_tx_id);
  delete from cashflow_api_log
   where user_id = uid
     and id not in (select id from cashflow_api_log where user_id = uid order by id desc limit 50);
  return true;
end;
$$;
revoke all on function log_wallet_event(text, text, text, text, text) from public;
grant execute on function log_wallet_event(text, text, text, text, text) to anon, authenticated;

-- Принимает оплату (или поступление) по ключу и создаёт операцию: расход в категории "Неразобранные",
-- доход в "Неразобранные доходы". Защита от дублей: одна и та же оплата может прийти дважды —
-- из Wallet и из уведомления банка.
drop function if exists add_wallet_transaction(text, numeric, text, bigint);
drop function if exists add_wallet_transaction(text, numeric, text, bigint, text);
drop function if exists add_wallet_transaction(text, numeric, text, bigint, text, text);
create or replace function add_wallet_transaction(
  p_token text,
  p_amount numeric,
  p_merchant text,
  p_ts bigint,
  p_source text default 'wallet',
  p_kind text default 'expense',
  p_bank text default null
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
  pfx text := case when p_source = 'notification' then 'n-' else 'w-' end;
  other_pfx text := case when p_source = 'notification' then 'w-' else 'n-' end;
  cat text := case when p_kind = 'income' then 'unsorted_income' else 'unsorted' end;
  acc text := null;
begin
  select user_id into uid from cashflow_api_tokens
   where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if uid is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;

  -- Wallet и уведомление банка об одной оплате приходят в одну и ту же секунду. Без очереди оба
  -- запроса не видят друг друга и создают две операции. Поэтому запросы одного пользователя
  -- выполняются строго по одному (замок снимается сам, когда запрос завершён).
  perform pg_advisory_xact_lock(hashtext('cashflow_wallet:' || uid::text));

  -- Счёт по банку: у карты в приложении указано слово из названия банка (kaspi, freedom…);
  -- ищем карту, чьё слово встречается в названии банка/карты из уведомления или Wallet.
  -- Не нашли — account_id остаётся пустым, и операция идёт на основную карту.
  if coalesce(p_bank, '') <> '' then
    select a->>'id' into acc
      from cashflow_accounts ca, jsonb_array_elements(ca.accounts) a
     where ca.user_id = uid
       and coalesce(a->>'bank', '') <> ''
       and position(lower(a->>'bank') in lower(p_bank)) > 0
     limit 1;
  end if;

  -- Повтор той же команды: та же сумма и магазин в пределах 30 секунд
  select id into existing from cashflow_transactions
   where user_id = uid and id like pfx || '%'
     and amount = p_amount
     and coalesce(note, '') = coalesce(m, '')
     and abs(timestamp - p_ts) < 30000
   limit 1;

  -- Та же оплата, пришедшая другим путём (Wallet ↔ уведомление): та же сумма в пределах 3 минут.
  -- Только для расходов: Wallet о входящих деньгах не сообщает.
  if existing is null and p_kind <> 'income' then
    select id into existing from cashflow_transactions
     where user_id = uid and id like other_pfx || '%'
       and amount = p_amount
       and abs(timestamp - p_ts) < 180000
     limit 1;
  end if;

  -- Проезд Onay: push Onay (без суммы, тариф) и «Покупка ONAY.KZ» из Kaspi — одна и та же поездка,
  -- если сумма совпала в пределах 3 минут. Названия у них разные, поэтому ищем по слову onay.
  if existing is null and p_kind <> 'income' and m ilike '%onay%' then
    select id into existing from cashflow_transactions
     where user_id = uid and id like 'n-%'
       and amount = p_amount
       and coalesce(note, '') ilike '%onay%'
       and abs(timestamp - p_ts) < 180000
     limit 1;
  end if;

  -- Дубль не создаём. Но если первое событие не знало карту (например, Wallet без названия карты),
  -- а повторное знает — дописываем карту, чтобы расход не остался на основной.
  if existing is not null then
    if acc is not null then
      update cashflow_transactions set account_id = acc
       where id = existing and user_id = uid and account_id is null;
    end if;
    return existing;
  end if;

  tx_id := pfx || p_ts::text || '-' || substr(md5(random()::text), 1, 8);
  insert into cashflow_transactions (id, user_id, category_id, amount, timestamp, note, account_id)
  values (tx_id, uid, cat, p_amount, p_ts, m, acc);
  return tx_id;
end;
$$;
revoke all on function add_wallet_transaction(text, numeric, text, bigint, text, text, text) from public;
grant execute on function add_wallet_transaction(text, numeric, text, bigint, text, text, text) to anon, authenticated;

-- Запомненные категории по магазинам (один раз разнесли магазин — дальше оплаты там попадают в ту же категорию сами)
create table if not exists cashflow_merchant_rules (
  user_id uuid references auth.users(id) on delete cascade primary key,
  rules jsonb not null default '[]'
);
alter table cashflow_merchant_rules enable row level security;
drop policy if exists "own data only" on cashflow_merchant_rules;
create policy "own data only" on cashflow_merchant_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
