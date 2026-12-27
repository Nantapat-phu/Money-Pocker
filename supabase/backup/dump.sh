#!/usr/bin/env bash
# Saves what people have stored into a new folder: DATABASE_URL=... dump.sh <folder>
# The tables themselves are not in it, because the migrations build them. Photos are files, so they are not in it either.
set -euo pipefail
umask 077
to=$1
unfinished=$to.unfinished
trap 'rm -rf "$unfinished"' EXIT
mkdir "$unfinished"

# Not saved: the secret of the schedule, and the numbers of the saves of the last day.
pg_dump "$DATABASE_URL" --data-only --no-owner --no-privileges \
  -t 'public.*' -t 'private.*' -t auth.users -t auth.identities \
  -T private.job_secret -T private.saved_requests | gzip > "$unfinished/data.sql.gz"
psql "$DATABASE_URL" -X -Atc 'select max(version) from supabase_migrations.schema_migrations' > "$unfinished/version.txt"
gunzip -c "$unfinished/data.sql.gz" |
  awk '!on && /^COPY / { table = $2; rows = 0; on = 1; next } on && /^\\\.$/ { print table, rows; on = 0; next } on { rows++ }' > "$unfinished/rows.txt"

mv "$unfinished" "$to"
