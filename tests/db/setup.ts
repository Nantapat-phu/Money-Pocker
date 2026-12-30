import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'

export const SERVER = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres'
export const addressOf = (name: string) => SERVER.replace(/\/[^/]*$/, `/${name}`)
const NAME = 'money_pocker_test'
export const DATABASE = addressOf(NAME)

const MIGRATIONS = 'supabase/migrations/'
const read = (file: string) => readFileSync(file, 'utf8')

/** A new database with a small stand-in for Supabase's own schemas, and nothing of the site. */
export async function emptyDatabase(name: string) {
  const server = new pg.Client(SERVER)
  await server.connect()
  await server.query(`drop database if exists ${name} with (force)`)
  await server.query(`create database ${name}`)
  await server.end()
  await runFiles(name, ['tests/db/stub.sql'])
}

/** The same with every migration in order. */
export async function createDatabase(name: string) {
  await emptyDatabase(name)
  await runFiles(name, readdirSync(MIGRATIONS).sort().map((file) => MIGRATIONS + file))
}

async function runFiles(name: string, files: string[]) {
  const db = new pg.Client(addressOf(name))
  await db.connect()
  for (const file of files) await db.query(read(file))
  await db.end()
}

export const setup = () => createDatabase(NAME)
