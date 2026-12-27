# The database

PostgreSQL on Supabase. Each file in [`migrations`](migrations) is one step, in the order of its name, and all of them together build the database from nothing.

The number in front of a name is the version the live database keeps for that step. Supabase compares the two on every push to `main` and runs the files it does not have yet, so a file that has run is never renamed.

```mermaid
%%{init: {"theme": "neutral"}}%%
erDiagram
  profiles ||--o{ accounts : has
  profiles ||--o{ categories : has
  accounts ||--o{ transactions : "money moves in or out"
  accounts ||--o{ cards : has
  categories |o--o{ transactions : groups
  categories |o--o{ spending_limits : "is limited by"
  subscriptions ||--o{ subscription_members : "is shared with"
  subscriptions |o--o{ transactions : "is paid by"
  installments |o--o{ transactions : "is paid by"
  bills |o--o{ transactions : "is paid by"
  loans |o--o{ transactions : "is lent and paid back by"
  import_batches |o--o{ transactions : "brings in"
```

Every amount that moves is one row in `transactions`. The other tables only say what that money belongs to, so nothing is counted twice.

There are 19 tables for the user's data. The ones not in the picture hold paydays, quick items, days without spending, suggestions that were turned down, forecasts, notifications and feedback. Two more tables belong to the system and can't be reached from the site.

## Who can reach what

- **Every row belongs to one user**, and row level security checks it on every table. The checks are in the database, so they also hold if the site has a bug.
- **A change is all or nothing.** The site sends the whole list of changes to `apply_changes`. If one of them fails, or somebody changed the same row first, none is saved.
- **Pressing twice saves once.** Each save carries its own number, and a number that was used before is not saved again.
- **The schedule has a secret of its own**, and the endpoints it calls refuse anybody without it.

## Backups

The free plan of Supabase makes none, so a Mac does: every table and the list of users, once a week. A copy holds what everybody has logged, so it never goes into this repository or a cloud folder, and it is deleted after 14 days. The site promises 30, which leaves room for a Mac that is off for two weeks.

**To set it up**, install [Postgres.app](https://postgresapp.com/downloads.html) and double-click [`mac.command`](backup/mac.command). It asks for the address of the database, puts the password into the Keychain, and makes the first backup. After that the Mac makes one by itself each week and says so when it can't.

**To bring a backup back:**

1. Make a new Supabase project in the same region and copy its *Session pooler* address from *Connect*. Take out the colon and the password in it. Do not link it to GitHub yet.
2. Run `DATABASE_URL='<that address>' supabase/backup/restore.sh '<folder of the backup>'`. It asks for the password, builds the tables with the migrations, adds the rows and counts them. A database that is in use is refused.
3. Turn on Google under *Authentication*, with the same client as before, and give the site the address and keys of the new project.

Everybody then signs in again and finds what they had on the day of the backup. Anybody who deleted their account after that day is in it too, and has to be deleted again. Profile photos are files and are not in a backup.

[`tests/db`](../tests/db) runs all of this against a real PostgreSQL, also as a second user who tries to read the first one's rows.
