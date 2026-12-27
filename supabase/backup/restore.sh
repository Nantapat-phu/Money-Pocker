#!/usr/bin/env bash
# Puts a backup into a new and empty Supabase project: DATABASE_URL=... restore.sh <folder>
# Everything happens in one transaction, so it is all there or nothing is.
set -euo pipefail
from=$1
migrations=$(dirname "$0")/../migrations
sql() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

if [ "$(sql -Atc "select to_regclass('public.profiles') is null and not exists (select from auth.users)")" != t ]; then
  echo 'This database is in use. Restore into a new project.' >&2
  exit 1
fi
gunzip -t "$from/data.sql.gz"

# The tables as they were on the day of the backup, then the rows, then every step that came later.
version=$(cat "$from/version.txt")
before=() after=() done=()
for file in "$migrations"/*.sql; do
  name=$(basename "$file" .sql)
  if [[ ${name%%_*} > $version ]]; then after+=(-f "$file"); else before+=(-f "$file"); fi
  done+=(-c "insert into supabase_migrations.schema_migrations (version, name) values ('${name%%_*}', '${name#*_}')")
done
sql --single-transaction -o /dev/null "${before[@]}" \
  -c 'set session_replication_role = replica' \
  -f <(gunzip -c "$from/data.sql.gz") \
  -c 'reset all' ${after[@]+"${after[@]}"} \
  -c 'create schema if not exists supabase_migrations' \
  -c 'create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)' \
  "${done[@]}"

while read -r table rows; do
  now=$(sql -Atc "select count(*) from $table")
  echo "$table: $now of $rows"
  [ "$now" = "$rows" ] || { echo 'The numbers differ. Do not use this copy.' >&2; exit 1; }
done < "$from/rows.txt"
