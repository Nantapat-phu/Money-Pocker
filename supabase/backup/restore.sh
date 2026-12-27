#!/usr/bin/env bash
# Puts a backup into a new and empty Supabase project: DATABASE_URL=... restore.sh <folder>
# Everything happens in one transaction, so it is all there or nothing is.
set -euo pipefail
. "$(dirname "$0")/connect.sh"
from=$1
migrations=$(dirname "$0")/../migrations
sql() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

# asked for here, so that it does not stay in the history of the Terminal
if [[ -t 0 && -z ${PGPASSWORD:-} ]]; then
  read -r -s -p 'Password of the new database: ' PGPASSWORD
  export PGPASSWORD
  echo
fi
empty=$(sql -Atc "select to_regclass('public.profiles') is null and not exists (select from auth.users)")
if [ "$empty" != t ]; then
  echo 'This database is in use. Restore into a new project.' >&2
  exit 1
fi
gunzip -t "$from/data.sql.gz"

# The tables as they were on the day of the backup, then the rows, then every step that came later.
version=$(cat "$from/version.txt")
before=() after=() counts=()
for file in "$migrations"/*.sql; do
  name=$(basename "$file" .sql)
  if [[ ${name%%_*} > $version ]]; then after+=(-f "$file"); else before+=(-f "$file"); fi
  after+=(-c "insert into supabase_migrations.schema_migrations (version, name) values ('${name%%_*}', '${name#*_}')")
done
while read -r table rows; do
  counts+=(-c "do \$\$ begin if (select count(*) from $table) <> $rows then raise '$table does not have the $rows rows of the backup'; end if; end \$\$")
done < "$from/rows.txt"

sql --single-transaction -o /dev/null \
  -c 'create schema if not exists supabase_migrations' \
  -c 'create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)' \
  "${before[@]}" \
  -c 'set session_replication_role = replica' -f <(gunzip -c "$from/data.sql.gz") -c 'reset all' \
  "${counts[@]}" "${after[@]}"
echo 'Everything is back:'
cat "$from/rows.txt"
