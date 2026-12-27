import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { asAdmin, closePool, fullUser, newUser } from './client'
import { addressOf, createDatabase, DATABASE, emptyDatabase } from './setup'

const folder = mkdtempSync(`${tmpdir()}/backup-`)
const COPY = 'money_pocker_copy'
const script = (name: 'dump' | 'restore', database: string, to: string) =>
  spawnSync(`supabase/backup/${name}.sh`, [to], { env: { ...process.env, DATABASE_URL: database, PGSSLMODE: 'disable' }, encoding: 'utf8' })

beforeAll(async () => {
  // Supabase keeps this list by itself
  await asAdmin('create schema supabase_migrations')
  await asAdmin('create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text)')
  await asAdmin(`insert into supabase_migrations.schema_migrations (version) values ('20261226174500')`)
})
afterAll(async () => {
  await asAdmin('drop schema supabase_migrations cascade')
  await closePool()
  rmSync(folder, { recursive: true })
})

async function inCopy<T extends pg.QueryResultRow>(work: (ask: (sql: string) => Promise<T[]>) => Promise<void>) {
  const db = new pg.Client(addressOf(COPY))
  await db.connect()
  try {
    await work(async (sql) => (await db.query<T>(sql)).rows)
  } finally {
    await db.end()
  }
}

test('DBS-13 a backup brings everything back', async () => {
  const { user } = await fullUser()
  await newUser('Only signed in')
  const tables = (await asAdmin<{ name: string }>(`select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname in ('public', 'auth')`)).map(({ name }) => name)
  const everything = [...tables, 'public.account_balances'].map((name) => [name, `select to_jsonb(t) as row from ${name} t order by to_jsonb(t)::text`] as const)
  const before = await Promise.all(everything.map(([, sql]) => asAdmin(sql)))
  expect(before.every((rows) => rows.length > 0)).toBe(true)

  const dump = script('dump', DATABASE, `${folder}/full`)
  expect(dump.stderr).toBe('')
  await emptyDatabase(COPY)
  const restore = script('restore', addressOf(COPY), `${folder}/full`)
  expect(restore).toMatchObject({ stderr: '', status: 0 })

  await inCopy(async (ask) => {
    for (const [n, [name, sql]] of everything.entries()) expect(await ask(sql), name).toEqual(before[n])
    const secret = 'select secret from private.job_secret'
    expect(await ask(secret)).toHaveLength(1)
    expect(await ask(secret)).not.toEqual(await asAdmin(secret))
    // the number of a new row goes on from the last one, and a new user gets the starter rows again
    await ask(`insert into public.transactions (user_id, happened_on, name, kind, amount, account_id, category_id)
      select '${user}', '2026-11-22', 'New', 'expense', 1, a.id, c.id from public.accounts a, public.categories c where a.user_id = '${user}' and c.user_id = a.user_id and a.is_main and c.name = 'Food'`)
    await ask(`insert into auth.users (raw_user_meta_data) values ('{}')`)
    expect((await ask(`select from public.profiles`)).length).toBe(before[tables.indexOf('public.profiles')]!.length + 1)
  })
})

test('DBS-14 a backup that is not whole, and a database that is in use, are left alone', async () => {
  expect(script('dump', addressOf('nobody_has_this'), `${folder}/none`).status).not.toBe(0)
  expect(existsSync(`${folder}/none`) || existsSync(`${folder}/none.unfinished`)).toBe(false)

  await newUser()
  expect(script('dump', DATABASE, `${folder}/cut`).status).toBe(0)
  expect(script('dump', DATABASE, `${folder}/cut`).stderr).toContain('already there')
  const file = `${folder}/cut/data.sql.gz`
  const whole = readFileSync(file)
  await emptyDatabase(COPY)
  const isRefused = async (reason: string) => {
    expect(script('restore', addressOf(COPY), `${folder}/cut`)).toMatchObject({ status: expect.not.toBeOneOf([0]), stderr: expect.stringContaining(reason) })
    await inCopy(async (ask) => expect(await ask(`select from pg_tables where schemaname in ('public', 'private')`)).toHaveLength(0))
  }
  writeFileSync(file, whole.subarray(0, whole.length / 2))
  await isRefused('unexpected end of file')
  writeFileSync(file, whole)
  const rows = readFileSync(`${folder}/cut/rows.txt`, 'utf8')
  writeFileSync(`${folder}/cut/rows.txt`, rows.replace(/(public\.profiles )(\d+)/, (_, name, n) => name + (Number(n) + 1)))
  await isRefused('public.profiles does not have')
  writeFileSync(`${folder}/cut/rows.txt`, rows)
  expect(script('restore', addressOf('nobody_has_this'), `${folder}/cut`).stderr).not.toContain('in use')

  await createDatabase(COPY)
  expect(script('restore', addressOf(COPY), `${folder}/cut`)).toMatchObject({ status: 1, stderr: expect.stringContaining('in use') })
})

test('DBS-15 a Mac makes a copy once a week and keeps none for longer than promised', async () => {
  await newUser()
  const home = `${folder}/home`
  const programs = `${folder}/programs`
  mkdirSync(home)
  mkdirSync(programs)
  const { username, password } = new URL(DATABASE)
  // what a Mac has and a test server does not
  const stand = (name: string, body: string) => writeFileSync(`${programs}/${name}`, `#!/bin/bash\n${body}\n`, { mode: 0o755 })
  stand('security', '[ "$1" = find-generic-password ] && echo "$KEYCHAIN" || true')
  stand('osascript', 'echo "$2" >> "$HOME/messages"')
  stand('tmutil', '')
  stand('launchctl', '')
  stand('date', `now="2027-01-04 09:00 $DAYS days"; case $1 in -v-*) d=\${1#-v-}; exec /bin/date -d "$now \${d%d} days ago" "$2";; *) exec /bin/date -d "$now" "$@";; esac`)
  const mac = (days: number, args: string[] = [], input = '', keychain = decodeURIComponent(password)) =>
    spawnSync('supabase/backup/mac.command', args, {
      input,
      encoding: 'utf8',
      env: { ...process.env, HOME: home, DAYS: String(days), KEYCHAIN: keychain, PGSSLMODE: 'disable', PATH: `${programs}:${process.env.PATH}` },
    })
  const backups = `${home}/Money Pocker Backups`
  const copies = () => readdirSync(backups).filter((name) => name.startsWith('20')).map((name) => name.slice(0, 10))

  expect(mac(0, [], `${DATABASE.replace(`${username}:${password}`, `${username}:pass@word/1`)}\n`)).toMatchObject({ status: 0, stdout: expect.stringContaining('public.profiles ') })
  expect(copies()).toEqual(['2027-01-04'])
  expect(readFileSync(`${backups}/.tool/address`, 'utf8')).toBe(`${DATABASE.replace(`:${password}@`, '@')}\n`)
  const plan = readFileSync(`${home}/Library/LaunchAgents/app.money-pocker.backup.plist`, 'utf8')
  expect(plan).toContain(`<string>${backups}/.tool/mac.command</string><string>plan</string>`)

  mac(0, ['plan'])
  expect(copies()).toEqual(['2027-01-04'])
  mac(7, ['plan'])
  expect(copies()).toEqual(['2027-01-04', '2027-01-11'])
  mac(15, ['plan'])
  expect(copies()).toEqual(['2027-01-11', '2027-01-19'])
  expect(existsSync(`${home}/messages`)).toBe(false)
  rmSync(`${backups}/.tool/address`)
  writeFileSync(`${backups}/.tool/address`, `${addressOf('nobody_has_this')}\n`)
  expect(mac(30, ['plan']).status).toBe(1)
  expect(copies()).toEqual([])
  expect(readFileSync(`${home}/messages`, 'utf8')).toContain('no backup for more than a week')
})
