-- The site checks every text and date, but a signed-in user can also ask the API directly.
-- Everybody shares one small database, so no account may be able to fill it alone.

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

-- A bill counts from the month it was made in, and every month since then is worked out. No bill is older than the site.
alter table public.bills add check (created_at between '2026-01-01' and '2200-12-31');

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

-- 50,000 transactions are 13 a day for ten years. The rest is far more than anybody needs, and least for what repeats every month.
do $$
declare
  most record;
begin
  for most in select * from (values
    ('public.transactions', 50000), ('public.notifications', 20000), ('private.saved_requests', 10000),
    ('public.loans', 10000), ('public.spending_limits', 10000), ('public.no_spend_days', 10000), ('public.dismissed_suggestions', 10000),
    ('public.import_batches', 5000), ('public.subscription_members', 5000),
    ('public.accounts', 500), ('public.cards', 500), ('public.categories', 500), ('public.subscriptions', 500), ('public.installments', 500), ('public.bills', 500)
  ) as t (name, rows) loop
    execute format('create trigger limit_rows after insert on %s referencing new table as added for each statement execute function private.limit_rows(%s)', most.name, most.rows);
  end loop;
end $$;

-- As it was, but it waits for the user's own save before it adds rows, as the count above does. The other way round they could wait for each other.
create or replace function public.claim_mail(owner uuid, alerts jsonb, sent_at timestamptz) returns bigint[] language plpgsql security invoker set search_path = '' as $$
declare
  ids bigint[];
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 0));
  insert into public.notifications (user_id, topic, subject, period_on)
    select owner, topic, subject, period_on from jsonb_to_recordset(alerts) as a (topic text, subject text, period_on date)
    on conflict do nothing;
  with claimed as (
    update public.notifications n set claimed_at = sent_at
    from jsonb_to_recordset(alerts) as a (topic text, subject text, period_on date)
    where n.user_id = owner and n.topic = a.topic and n.subject = a.subject and n.period_on = a.period_on
      and n.emailed_at is null and n.dismissed_at is null
      -- no round runs for longer than 5 minutes, so an older claim is of one that stopped
      and (n.claimed_at is null or n.claimed_at <= sent_at - interval '9 minutes')
    returning n.id)
  select coalesce(array_agg(id), '{}') into ids from claimed;
  return ids;
end $$;
