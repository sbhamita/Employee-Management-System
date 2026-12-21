# Deployment guide

This application is a Node.js and Express service. XAMPP is only the local MySQL setup used during development. Production should use a supported Node.js host, a managed or self-hosted MySQL 8 server, and HTTPS.

This guide describes the deployment process. It does not claim that a public host, domain, or certificate has already been provisioned. Those steps need an account on the chosen provider.

## Architecture

```text
Browser
   |
   | HTTPS
   v
Reverse proxy (Nginx or Caddy)
   |
   | HTTP on localhost
   v
Node.js process (`npm start`)
   |
   +--> MySQL 8 (`employee_management`)
   +--> `logs/app.log`
   +--> `public/uploads/employees`
   +--> `uploads/leaves`
```

Use one Node process, or several processes that share the same MySQL session store. Do not use the development memory session store in production.

## Prerequisites

- A Node.js host that can run Node.js 18 or newer
- MySQL 8, either managed or self-hosted
- A process manager such as systemd, PM2, or the host's Node process runner
- A reverse proxy such as Nginx or Caddy that terminates HTTPS
- A domain name if the site will be public
- Disk space for profile images, leave documents, logs, and database backups

Suitable hosting options include a Linux VPS, a managed Node platform, or a container host. Choose one that lets you set environment variables, keep a persistent disk for uploads, and reach MySQL over a private network when possible.

## Database

1. Create a dedicated database and a restricted MySQL user. Do not use `root` in production.
2. Grant that user only the privileges the application needs on `employee_management`: `SELECT`, `INSERT`, `UPDATE`, `DELETE`, and `CREATE` if the session store must create the `sessions` table on first start.
3. Import `database/schema.sql`, then `database/seed.sql` for a new database.
4. If the database already exists from an earlier phase, run `database/migrations/001_attendance_half_day_remarks.sql`, `database/migrations/002_leave_management.sql`, and `database/migrations/003_security_hardening.sql` once each. Do not re-import `schema.sql` on a live database. That file drops tables.

Example restricted user:

```sql
CREATE DATABASE employee_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'ems_app'@'%' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE ON employee_management.* TO 'ems_app'@'%';
FLUSH PRIVILEGES;
```

`database/seed.sql` stores a bcrypt hash for the local development admin. It does not store a production password. After the first production login, change that password or create a new admin with `npm run admin:create` and disable the seeded account. New passwords must be at least 10 characters and include upper case, lower case, a number, and a symbol.

Do not copy a local XAMPP `root` account, empty password, or phpMyAdmin setup into production.

## Environment

Copy `.env.example` to `.env` on the server, or set the same names in the host's environment panel. Do not commit `.env`.

Required production values:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | HTTP port behind the reverse proxy |
| `SESSION_SECRET` | Unique secret of at least 32 characters |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `APP_URL` | Public HTTPS URL |

Optional values include `SESSION_MAX_AGE`, `DB_POOL_SIZE`, `CORS_ORIGIN`, `LOG_LEVEL`, and the rate-limit settings. `CORS_ORIGIN` must be one exact origin. `*` is rejected in production.

Production refuses to start when `SESSION_SECRET` is missing, shorter than 32 characters, or still a documented placeholder. Production also refuses to start when MySQL is unavailable.

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Application startup

On the server, from the project root:

```bash
npm ci --omit=dev
npm start
```

`npm start` runs `node server.js`. The process validates the environment, connects to MySQL, and listens on `PORT`.

Keep the process running with systemd or PM2. Example PM2 start:

```bash
pm2 start server.js --name employee-ms
pm2 save
```

Health checks:

- `GET /health`
- `GET /api/v1/health`

Both report application and database availability. They do not return credentials. A load balancer or uptime monitor should call `/health` and treat `data.database` other than `up` as a failure.

## Domain and HTTPS

1. Point the domain's DNS `A` or `CNAME` record at the host.
2. Terminate TLS at the reverse proxy and forward to Node on localhost.
3. Set `NODE_ENV=production` so session cookies are `Secure`, HSTS is enabled, and the app trusts one proxy hop.
4. Set `APP_URL` to the public `https://` address.

Example Nginx location:

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

Serve the site only over HTTPS. Session cookies use `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Production sessions are stored in the MySQL `sessions` table.

Obtain certificates from the host, Let's Encrypt, or the reverse proxy. Renew them before they expire.

## Monitoring

- Watch `/health` from an uptime checker.
- Keep `logs/app.log` and rotate it. The application already rotates at 5 MB and keeps five older files.
- Alert when MySQL is unreachable, disk space for uploads is low, or the Node process restarts repeatedly.
- Review failed-login and lockout log lines. Passwords, session secrets, cookies, and database passwords are not logged.

## Logs

Production writes structured logs to `logs/app.log` and rotates the file at 5 MB, keeping five older files. Passwords, session secrets, cookies, and database passwords are not logged.

## Static files and uploads

CSS, JavaScript, and the default avatar are public. Employee profile images under `/uploads/employees` require a signed-in admin session. Leave documents are downloaded only through `/admin/leaves/:id/document`.

Keep `public/uploads/employees` and `uploads/leaves` on persistent storage. A host that replaces the filesystem on each deploy will lose uploaded files unless those folders are mounted separately.

## Backup

See [DATABASE_BACKUP.md](DATABASE_BACKUP.md). Take a dump before the first production cutover and before every later migration.

## First production check

1. `GET /health` reports application and database `up`.
2. Sign in over HTTPS and confirm the cookie is `Secure`.
3. Open the dashboard and confirm the counts match MySQL.
4. Upload a small profile image and confirm it is not public without a session.
5. Sign out and confirm `/admin/dashboard` redirects to login.
6. Confirm `.env`, dumps, and upload folders are not in Git.
