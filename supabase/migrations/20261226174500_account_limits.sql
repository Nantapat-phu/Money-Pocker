-- The site checks every text and date, but a signed-in user can also ask the API directly.
-- Everybody shares one small database, so nobody may be able to fill it.

-- The same lengths as in the forms. A path is two ids, and some capital letters become two when they are made small.
alter table public.profiles add check (char_length(photo_path) <= 100);
alter table public.accounts add check (char_length(bank_name) <= 40);
alter table public.categories add check (char_length(emoji) <= 8), add check (char_length(description) <= 90);
alter table public.notifications add check (char_length(subject) <= 60);
alter table public.dismissed_suggestions add check (char_length(name_key) <= 240);

-- Forms take 1900 to 2199. What follows a payment can be due a little later.
do $$
declare
  c record;
begin
  for c in select table_name, column_name from information_schema.columns
    where table_schema = 'public' and data_type = 'date' and table_name in
      ('transactions', 'spending_limits', 'subscriptions', 'installments', 'loans', 'no_spend_days', 'notifications') loop
    execute format('alter table public.%I add check (%I between ''1900-01-01'' and ''2200-12-31'')', c.table_name, c.column_name);
  end loop;
end $$;

-- Runs once per save, so an import of 5,000 rows is counted once. The lock is the one of apply_changes:
-- two saves at the same moment cannot both take the last place.
create function private.limit_rows() returns trigger language plpgsql set search_path = '' as $$
declare
  owner uuid;
  used bigint;
begin
  for owner in select distinct user_id from added loop
    perform pg_advisory_xact_lock(hashtextextended(owner::text, 0));
    execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name) into used using owner;
    if used > tg_argv[0]::int then raise exception 'account_full'; end if;
  end loop;
  return null;
end $$;
revoke execute on function private.limit_rows() from public;

-- 50,000 transactions are 13 a day for ten years. The rest is far more than anybody needs.
do $$
declare
  t text;
begin
  foreach t in array '{public.transactions,public.notifications,public.accounts,public.cards,public.categories,public.spending_limits,
    public.subscriptions,public.subscription_members,public.installments,public.bills,public.loans,public.import_batches,
    public.no_spend_days,public.dismissed_suggestions,private.saved_requests}'::text[] loop
    execute format('create trigger limit_rows after insert on %s referencing new table as added for each statement execute function private.limit_rows(%s)',
      t, case t when 'public.transactions' then 50000 when 'public.notifications' then 20000 else 10000 end);
  end loop;
end $$;
