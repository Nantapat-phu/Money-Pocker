#!/bin/bash
# Keeps backups on a Mac. Double-click it once: it asks where the database is, makes the first backup and plans the next ones.
# The Mac then runs it with "plan" at every sign-in and every noon. It backs up once a week and deletes what is older than 21 days.
set -euo pipefail
umask 077
export PATH="/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH"

home="$HOME/Money Pocker Backups"
tool="$home/.tool"
key='Money Pocker database'
label=app.money-pocker.backup
plan="$HOME/Library/LaunchAgents/$label.plist"
day() { date -v-"$1"d +%F; }
newest() { ls "$home" | grep '^20.*[0-9]$' | tail -1; }

back_up() {
  export PGSSLMODE=${PGSSLMODE:-require} PGCONNECT_TIMEOUT=20
  PGPASSWORD=$(security find-generic-password -s "$key" -w)
  export PGPASSWORD
  DATABASE_URL=$(cat "$tool/address") "$tool/dump.sh" "$home/$(date '+%F %H.%M.%S')"
}

if [ "${1:-}" = plan ]; then
  # the Privacy page promises 30 days, so old copies go first, also when the backup itself fails
  for copy in "$home"/20*; do
    name=$(basename "$copy")
    if [[ -e $copy && ${name:0:10} < $(day 21) ]]; then rm -rf "$copy"; fi
  done
  last=$(newest || true)
  if [[ ${last:0:10} > $(day 7) ]]; then exit; fi
  back_up && exit
  # one bad day is no news: without a connection the next noon tries again
  if [[ ${last:0:10} < $(day 9) ]]; then
    osascript -e 'display notification "Money Pocker has had no backup for more than a week. Open mac.command again." with title "Backup failed"'
  fi
  exit 1
fi

if ! command -v pg_dump > /dev/null; then
  echo 'Install Postgres.app first: https://postgresapp.com/downloads.html'
  exit 1
fi
mkdir -p "$tool" "$(dirname "$plan")"
tmutil addexclusion "$home" # Time Machine would keep the copies for longer than promised
here=$(cd "$(dirname "$0")" && pwd)
if [ "$here" != "$tool" ]; then cp "$here/dump.sh" "$here/mac.command" "$tool/"; fi
chmod 700 "$tool"/*.*

echo 'In Supabase, press Connect at the top, choose Session pooler and copy the line that starts with postgresql://'
read -r -p 'Paste it here: ' address
# the password goes into the Keychain, never into a file
address=$(printf %s "$address" | sed -E 's#^(postgres(ql)?://[^:/@]+):.*@#\1@#')
if ! [[ $address =~ ^postgres(ql)?://[^:/@]+@[a-z0-9.:-]+/[a-z_]+$ ]]; then
  echo 'That is not the line. Double-click this file to try again.'
  exit 1
fi
echo "$address" > "$tool/address"
echo 'Now the password of the database, twice. Nothing shows while you type.'
security add-generic-password -U -a postgres -s "$key" -w

if ! back_up; then
  echo 'No backup was made. The reason is above. Double-click this file to try again.'
  exit 1
fi

cat > "$plan" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$tool/mac.command</string><string>plan</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>12</integer><key>Minute</key><integer>0</integer></dict>
</dict></plist>
XML
launchctl bootout "gui/$(id -u)/$label" 2> /dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plan"

echo
cat "$home/$(newest)/rows.txt"
echo
echo "Done. The backup is in $home, and the next ones come by themselves once a week."
