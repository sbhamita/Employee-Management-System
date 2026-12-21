# Database backup and recovery

These commands use the MySQL client tools. They do not restore over the current development database unless you choose a different database name.

## Initialize a new database

A new developer can create every table from the SQL files. Manual table creation is not required.

1. Start MySQL.
2. Import `database/schema.sql`.
3. Import `database/seed.sql` once.
4. Confirm the result with `npm run db:test`.
5. Create any extra admin with `npm run admin:create`. Do not put a real password in `seed.sql`.

`database/seed.sql` stores a bcrypt hash for the local development account. Sample departments, designations, employees, attendance, and leave rows are included so the dashboard has data on first login.

If the database already exists from an earlier phase, run the files in `database/migrations/` once each instead of re-importing `schema.sql`.

On this Windows development machine the client is `C:\xampp\mysql\bin\mysqldump.exe` and `C:\xampp\mysql\bin\mysql.exe`. On a Linux server, use `mysqldump` and `mysql` from the MySQL package.

## Export

Full database, including routines and a consistent InnoDB snapshot:

```bash
mysqldump --single-transaction --routines --triggers --default-character-set=utf8mb4 -h 127.0.0.1 -u ems_app -p employee_management > employee_management-backup.sql
```

Local XAMPP example, with the default empty root password:

```bash
C:\xampp\mysql\bin\mysqldump.exe --single-transaction --routines --triggers --default-character-set=utf8mb4 -h 127.0.0.1 -u root employee_management > employee_management-backup.sql
```

Also copy uploaded files:

- `public/uploads/employees`
- `uploads/leaves`

A database dump without those folders restores rows whose image or document paths no longer exist.

## Restore

Restore into a new database first, then verify it. Do not restore over `employee_management` until that check passes.

```bash
mysql -h 127.0.0.1 -u ems_app -p -e "CREATE DATABASE employee_management_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -h 127.0.0.1 -u ems_app -p employee_management_restore < employee_management-backup.sql
```

Point a staging copy of the app at `employee_management_restore` and confirm that admin login, employee counts, attendance, and leave rows match the backup date.

Only after that verification, restore the production database during a maintenance window:

```bash
mysql -h 127.0.0.1 -u ems_app -p employee_management < employee_management-backup.sql
```

That restore replaces the current production rows. Take a fresh dump immediately before it.

## Schedule and storage

- Take a dump at least daily, and before every migration.
- Keep at least 7 daily copies and 4 weekly copies.
- Store backups off the application server, encrypted, with access limited to operators.
- Do not keep backup files in the Git repository or in `public/`.
- Test a restore on a spare database every month.

## Recovery verification

After a restore, check:

1. `SELECT COUNT(*) FROM employees;`
2. `SELECT COUNT(*) FROM attendance;`
3. `SELECT COUNT(*) FROM leave_requests;`
4. Admin login
5. One employee profile image and one leave document, if those files were backed up
6. `GET /health` reports `database: up`
