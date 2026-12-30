# How the other scripts reach the database: with the programs of Postgres.app if it is there,
# and only if the server proves that it is Supabase. The certificate is the one Supabase gives out for all its databases.
export PATH="/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH"
export PGSSLMODE=${PGSSLMODE:-verify-full} PGCONNECT_TIMEOUT=20
PGSSLROOTCERT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/prod-ca-2021.crt"
export PGSSLROOTCERT
if ! command -v pg_dump > /dev/null; then
  echo 'Install Postgres.app first: https://postgresapp.com/downloads.html' >&2
  exit 1
fi
