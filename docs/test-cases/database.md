# Database rules

The approved schema has its own SQL test with 42 checks. These cases are the rules the site leans on, plus the gaps that code must close.

[How to read these tables](README.md)

| ID | Covers | Level | What it proves | Given and when | Then |
|---|---|---|---|---|---|
| DBS-01 | A2, A5 | db | Row level security is on for every table | List the tables in the public schema | All 19 have row level security and a policy. A new table without them fails this test |
| DBS-02 | A2 | db | A signed-out visitor reaches no table and no view | Read every table and both views without signing in | Permission denied for all of them |
| DBS-03 | A6 | db | Deleting a user leaves no row behind | A user has rows in all 19 tables. Delete the user | 0 rows are left in every table |
| DBS-04 | J3, Q1 | db | Users cannot change what only the server may change | A user sets emailed_at on an alert, the status of their feedback, and a row in forecasts | All three are refused |
| DBS-05 | B3 | db | The balance view agrees with the ledger rules | Load the November sample and read account_balances | Everyday 3,330, Wallet 411, Cash 380, Credit card -640, the same as the code gives |
| DBS-06 | I2 | db | The loan view agrees with the ledger rules | Load the sample and read loan_balances | Mint 300 and 219, Ploy total 500 and 300 left |
| DBS-07 | B7 | db | A profile without a name still works | Create a user whose Google account gives no name | The name is "You" |
| DBS-08 | B4, C1, F2, G2, I2 | db | Rules the tables do not hold are held by the server | Send these straight to the server, past the forms: an entry on a removed account, a new entry on a future date, a third payment of a 2-payment plan, 150 back on a loan of 100, friend shares above the price, and a credit card without a bill day | All six are refused. The tables alone accept them, so a check in the form is not enough |
| DBS-09 | C1 | db | Two edits at once do not lose one in silence | Open the same entry in two tabs. Save 100 in the first, then 200 in the second | The second is told that the entry has changed since it was opened, and nothing is lost without a word |
| DBS-10 | C1 | db | A save that is tried again is saved once | Send the same changes with the same id twice at the same moment. Send a refused save again, corrected, with its id. Let somebody else use the same id | Saved once, and the second answer says so. The corrected one is saved. The other person is not held back |
| DBS-11 | A5 | db | A text or a date that no form allows is refused | Send straight to the server, past the forms: a bank name of 41 characters, 9 characters as the emoji of a category, a description of 91, the path of a photo of 101, a dismissed name of 241, a bill made in the year 1, and entries on 1 January 1800 and on infinity. Then send the longest that the forms allow | All of the first are refused, and the second are saved |
| DBS-12 | A5 | db | One account cannot fill the database that everybody shares | A user has 49,999 transactions. Send two in one save, then one, then one more. Then look at every table a user can add rows to | Two and the last one are refused with a message, and one is saved. Another user is not held back. Every such table has a limit, and so has a new one or this test fails. A mail round at the same moment as a save stops neither |
| DBS-13 | A5 | db | A backup brings everything back | Somebody has a row in every table, and one more account has only signed in. Back up, then restore into an empty database | Every table has the same rows as before, balances included. Nobody gets a second set of starter categories, and a new transaction gets a number nobody has. The secret of the schedule is a new one |
| DBS-14 | A5 | db | A backup that is not whole, and a database that is in use, are left alone | Back up a database that cannot be reached. Restore a backup that was cut short, and restore into a database that already has the tables of the site | No folder is left by the first. The second leaves the new database empty. The third is refused before anything changes |
| DBS-15 | A5, A6 | db | A Mac makes a copy once a week and keeps none for longer than promised | Set it up with an address that has a password in it. Then run what the Mac runs every noon: the same day, 7 days later, 22 days later, and 36 days later without a connection | One copy at first and none more on the same day. A second after 7 days. After 22 days the first is gone. Without a connection the old ones still go, and a message says that the backup failed. The password is in no file |
