import { afterAll, expect, test } from 'vitest'
import type { Change } from '@/domain/changes'
import { apply, as, asAdmin, asService, closePool, idsOf, newUser } from './client'

afterAll(closePool)

const DAY = '2026-11-22'

test('DBS-11 a text or a date that no form allows is refused', async () => {
  const user = await newUser()
  const id = await idsOf(user)
  const add = (table: string, row: Record<string, unknown>) => apply(user, [{ op: 'insert', table, rows: [row] } as Change])
  const set = (sql: string, value: string) => as(user, sql, [value])
  const bank = (length: number) => set('update public.accounts set bank_name = $1 where is_main', 'é'.repeat(length))
  const category = (emoji: number, description: number) => add('categories', { name: 'New', kind: 'income', emoji: '🍜'.repeat(emoji), description: 'é'.repeat(description) })
  const photo = (length: number) => set('update public.profiles set photo_path = $1', 'a'.repeat(length))
  const dismissed = (length: number) => add('dismissed_suggestions', { name_key: 'a'.repeat(length) })
  const entry = (happened_on: string) => add('transactions', { happened_on, name: 'Lunch', kind: 'expense', amount: 50, account_id: id.Cash, category_id: id.Food })

  for (const [name, send] of Object.entries({
    bank: () => bank(41), emoji: () => category(9, 1), description: () => category(1, 91), photo: () => photo(101), dismissed: () => dismissed(241),
    'an old day': () => entry('1800-01-01'), infinity: () => entry('infinity'), 'an old bill': () => add('bills', { name: 'Rent', amount: 1, due_day: 1, account_id: id.Cash, category_id: id.Food, created_at: '0001-01-01' }),
    'a day off': () => add('no_spend_days', { day: '-infinity' }),
  })) await expect(send(), name).rejects.toThrow('violates check constraint') // prettier-ignore

  await bank(40)
  await category(8, 90)
  await photo(100)
  // some capital letters become two when they are made small
  await dismissed(240)
  await entry('1900-01-01')
  await entry('2199-12-31')
})

test('DBS-12 one account cannot fill the database that everybody shares', async () => {
  const [user, friend] = [await newUser(), await newUser()]
  const entries = async (of: string, count: number) => {
    const id = await idsOf(of)
    return apply(of, [{ op: 'insert', table: 'transactions', rows: Array.from({ length: count }, () => ({ happened_on: DAY, name: 'Lunch', kind: 'expense', amount: 50, account_id: id.Cash, category_id: id.Food })) } as Change])
  }
  const { Cash, Food } = await idsOf(user)
  await asAdmin(
    `insert into public.transactions (user_id, happened_on, name, kind, amount, account_id, category_id)
     select $1, $2, 'Lunch', 'expense', 50, $3, $4 from generate_series(1, 49999)`,
    [user, DAY, Cash, Food],
  )
  await expect(entries(user, 2)).rejects.toThrow('account_full')
  await entries(user, 1)
  await expect(entries(user, 1)).rejects.toThrow('account_full')
  await entries(friend, 2)
})

test('DBS-12 every table that a user can add rows to has a limit', async () => {
  const open = await asAdmin<{ name: string }>(`
    select c.relname as name from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_any_column_privilege('authenticated', c.oid, 'insert')
      and not exists (select from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'limit_rows')
    order by 1`)
  // at most 31 days, 5 places, and 10 messages a day
  expect(open.map((t) => t.name)).toEqual(['feedback', 'paydays', 'quick_items'])
})

test('DBS-12 a mail round and a save at the same moment do not wait for each other', async () => {
  const user = await newUser()
  const key = { topic: 'payment_due', subject: 'bill:7', period_on: DAY }
  const dismiss = () => apply(user, [{ op: 'insert', table: 'notifications', rows: [{ ...key, dismissed_at: DAY }] } as Change])
  await dismiss()
  for (let i = 0; i < 20; i++) {
    await asAdmin('delete from public.notifications where user_id = $1', [user])
    const both = await Promise.allSettled([dismiss(), asService('select public.claim_mail($1, $2, now())', [user, JSON.stringify([key])])])
    // the second to write the same row can be refused as a double, but nobody is stopped
    for (const one of both) if (one.status === 'rejected') expect(String(one.reason)).toContain('duplicate key')
  }
})
