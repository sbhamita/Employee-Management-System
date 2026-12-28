# Employee Management System

Admin application for managing employees, departments, designations, attendance, and leave. Pages are server-rendered with EJS. Records are stored in MySQL. The same operations are available through a versioned REST API. Employees use a separate React portal for their own profile, attendance, leave, and notifications.

## Project overview

The system gives an administrator one place to keep people records, organization structure, daily attendance, and leave. Dashboard totals, charts, and reports are read from MySQL.

### Main features

- Admin login, logout, session protection, and role checks
- Dashboard statistics, charts, recent employees, and recent leave requests
- Employee create, view, edit, delete, search, filter, pagination, and profile images
- Department and designation management with blocked unsafe deletes
- Attendance marking, history, calendar, reports, and CSV export
- Leave applications, approval and rejection, balances, calendar, reports, and CSV export
- REST API at `/api/v1`, plus a compatibility prefix at `/api`
- React employee portal for registration, login, dashboard, profile, attendance, leave, and notifications
- Automated tests, Postman collection, schema, seed data, and deployment notes

### Technology stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js 18+ |
| Server | Express.js |
| Views | EJS admin dashboard and a separate React employee portal |
| Database | MySQL 8 with mysql2 |
| Auth | bcrypt, express-session, express-mysql-session |
| Validation and uploads | express-validator, Multer |
| Security and logging | Helmet, express-rate-limit, pino |

## Installation

### Prerequisites

1. Node.js 18 or newer
2. MySQL 8. Local Windows development in this project uses XAMPP on port `3306`
3. npm

XAMPP is a local development convenience. Production should use a dedicated MySQL server. See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

### Node.js setup

Install Node.js, then confirm:

```bash
node -v
npm -v
```

### MySQL setup

Start MySQL. On this Windows development machine, start MySQL from the XAMPP Control Panel. phpMyAdmin is available at [http://localhost/phpmyadmin](http://localhost/phpmyadmin) when Apache is also running.

### Dependency installation

```bash
npm install
```

`npm audit` currently reports 2 moderate advisories in `minimatch`, which Nodemon uses during development. Do not run `npm audit fix --force` for that notice. The suggested fix downgrades Nodemon.

### Environment configuration

```powershell
Copy-Item .env.example .env
```

Set `SESSION_SECRET` to a long random string. Do not commit `.env`.

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port. Default `3000`. |
| `NODE_ENV` | `development` or `production` |
| `SESSION_SECRET` | Signs the session cookie. Required and at least 32 characters in production. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `APP_URL` | Public application URL |

The full list is in `.env.example`.

## Database

### Database creation and schema import

Import `database/schema.sql`. That file creates `employee_management` and the application tables. Re-importing it drops those tables.

```powershell
$schema = (Resolve-Path database\schema.sql).Path.Replace('\', '/')
& 'C:\xampp\mysql\bin\mysql.exe' --protocol=TCP -h 127.0.0.1 -P 3306 -u root -e "source $schema"
```

### Seed data

Import `database/seed.sql` once after the schema. The seed stores a bcrypt hash for the local development admin. It does not store a production password.

```powershell
$seed = (Resolve-Path database\seed.sql).Path.Replace('\', '/')
& 'C:\xampp\mysql\bin\mysql.exe' --protocol=TCP -h 127.0.0.1 -P 3306 -u root -e "source $seed"
```

Local development sign-in after seed import:

- Email: `admin@ems.local`
- Password: `Admin@12345`

Change that password before any shared or production use.

If the database was created before later phases, run the files in `database/migrations/` once each, in numeric order. A fresh `schema.sql` import already includes those changes. For an existing database, `npm run db:employee-portal` adds the employee login columns and portal tables without dropping current rows.

### Admin creation

```powershell
$env:ADMIN_NAME = "Avery Admin"
$env:ADMIN_EMAIL = "avery@example.com"
$env:ADMIN_PASSWORD = "choose-a-long-password"
$env:ADMIN_ROLE = "super_admin"
npm run admin:create
```

New passwords must be at least 10 characters and include upper case, lower case, a number, and a symbol. The script does not print the password and does not replace an existing account.

### Backup and restore

See [docs/DATABASE_BACKUP.md](docs/DATABASE_BACKUP.md). Keep dumps out of Git.

## Application execution

Development:

```bash
npm run dev
```

Production-style start:

```bash
npm start
```

Local URL: [http://localhost:3000](http://localhost:3000)

Admin login: [http://localhost:3000/admin/login](http://localhost:3000/admin/login)

Employee portal, after `cd employee-portal && npm install && npm run dev`: [http://localhost:5173](http://localhost:5173)

Seeded employee login: `priya.sharma@ems.local` / `Employee@12345`

See [docs/EMPLOYEE_PORTAL_SETUP.md](docs/EMPLOYEE_PORTAL_SETUP.md) and [docs/EMPLOYEE_REGISTRATION_GUIDE.md](docs/EMPLOYEE_REGISTRATION_GUIDE.md). New portal registrations stay pending until an administrator approves them at `/admin/employees/registrations`.

Health check: [http://localhost:3000/health](http://localhost:3000/health)

A successful health response reports `application` and `database` as `up`. It does not return credentials.

## Modules

### Authentication

`GET /admin/login` renders the sign-in page. A valid password creates an `ems.sid` session and opens the dashboard. Logout destroys the session. Protected pages redirect guests to login. `/admin/settings` is limited to `super_admin`.

### Dashboard

`/admin/dashboard` shows total, active, and inactive employees, departments, designations, present today, absent today, and pending leave. Cards link to the matching module. Charts and recent lists come from MySQL.

### Employee management

`/admin/employees` lists, searches, filters, and paginates employees. Admins can add, view, edit, and delete employees, including a JPG, PNG, or WEBP profile picture up to 2 MB. `/admin/employees/registrations` reviews pending employee portal registrations.

### Department management

`/admin/departments` manages departments and shows employee and designation counts. A department with linked records cannot be deleted.

### Designation management

`/admin/designations` manages job titles and their department. A designation with assigned employees cannot be deleted or moved to another department.

### Attendance management

`/admin/attendance` shows the daily summary. Admins can mark attendance, edit a row, filter records, open one employee's history, view a calendar, and export CSV reports.

### Leave management

`/admin/leaves` shows request totals. Admins can create an application, approve or reject a pending request, review balances, open history, view the approved-leave calendar, and export CSV reports.

### REST APIs

Use `/api/v1`. Sign in with `POST /api/v1/auth/login` and send the session cookie on later requests. `/api` uses the same controllers and the same session requirement.

Documentation: [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)

## Authentication and browser history

`GET /admin/login` is available only to guests. A valid password regenerates the session id and opens the dashboard. Logout destroys the server session and clears `ems.sid`.

Every `/admin` and API response that can contain signed-in data sends:

```http
Cache-Control: no-store, no-cache, must-revalidate, private
Pragma: no-cache
Expires: 0
```

Unauthenticated requests to protected pages redirect to `/admin/login`. A leftover session cookie redirects to `/admin/login?expired=1`. Browser Back and Forward never restore access by themselves. The server checks the session on every protected request. A signed-in admin who opens the login page is sent to the dashboard.

## Testing

Start MySQL before the automated suites. Playwright starts its own server on port 3001.

```bash
npm test
npm run test:unit
npm run test:api
npm run test:coverage
npx playwright install chromium
npm run test:e2e
npm run test:security
npm run db:test
npm run api:test
npm run auth:test
npm run dashboard:test
npm run employee:test
npm run org:test
npm run attendance:test
npm run leave:test
```

`npm test` runs the unit suite and then the HTTP suite. `npm run test:api` rebuilds `employee_management_test` and does not use the development database. The older module scripts call `http://127.0.0.1:3000` and clean up the rows they create.

`npm run auth:test` deliberately triggers the login rate limit. Restart the server afterward if you need to sign in immediately from the same machine.

Latest recorded results are in [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md). CRUD rules are in [docs/CRUD_VALIDATION_REPORT.md](docs/CRUD_VALIDATION_REPORT.md). UI standards are in [docs/UI_UX_GUIDELINES.md](docs/UI_UX_GUIDELINES.md). The layout redesign is recorded in [docs/UI_UX_REDESIGN_REPORT.md](docs/UI_UX_REDESIGN_REPORT.md). Modal CRUD is recorded in [docs/UI_UX_MODAL_REDESIGN_REPORT.md](docs/UI_UX_MODAL_REDESIGN_REPORT.md).

Admin pages load Bootstrap, Bootstrap Icons, and `/css/admin.css`. That stylesheet imports the shared design system, layout, sidebar, components, forms, modals, tables, dashboard, auth, and responsive files. Employee portal visual standards are recorded in [docs/EMPLOYEE_PORTAL_UI_UX_IMPROVEMENT.md](docs/EMPLOYEE_PORTAL_UI_UX_IMPROVEMENT.md). Listing pages load `/js/modal-manager.js` and the module script for that page. No extra frontend build step is required. Modal CRUD behavior is recorded in [docs/UI_UX_MODAL_REDESIGN_REPORT.md](docs/UI_UX_MODAL_REDESIGN_REPORT.md).

### Postman

1. Import `postman/Employee_Management_System.postman_collection.json`
2. Import `postman/Employee_Management_System.postman_environment.json`
3. Enable cookies
4. Run Authentication / Login before the other version 1 requests

The older compatibility collection is `postman/employee-management-api.postman_collection.json`.

The earlier module-script results remain in [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md). The completion checklist is in [docs/QUALITY_CHECKLIST.md](docs/QUALITY_CHECKLIST.md). The final audit is in [docs/FINAL_APPLICATION_AUDIT.md](docs/FINAL_APPLICATION_AUDIT.md).

## Deployment

Production needs `NODE_ENV=production`, a strong `SESSION_SECRET`, a restricted MySQL user, HTTPS, and the MySQL session store. Do not reuse a local XAMPP root account.

- [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
- [docs/DATABASE_BACKUP.md](docs/DATABASE_BACKUP.md)
- [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)

A public host, domain, and certificate still have to be provisioned. This repository does not claim that hosted deployment has been completed.

## Project folder structure

```text
employee_ms/
├── config/                 Environment, database pool, and sessions
├── controllers/            HTTP handlers
├── models/                 Parameterized SQL
├── services/               Business rules
├── routes/                 Admin pages and REST APIs
├── middleware/             Auth, roles, CSRF, validation, uploads
├── views/                  EJS pages and shared layout
├── public/                 CSS design system, JavaScript, and public images
├── database/               schema.sql, seed.sql, migrations
├── scripts/                Admin creation and module checks
├── tests/                  Version 1 API and security tests
├── postman/                API collections and environment
├── docs/                   API, security, deployment, backup, overview, employee portal
├── employee-portal/        React employee self-service application
├── app.js
├── server.js
├── .env.example
└── package.json
```

## Screenshots

Capture these from the running application:

1. Admin login
2. Admin dashboard
3. Employee listing
4. Employee creation form
5. Department management
6. Designation management
7. Attendance dashboard
8. Attendance records
9. Leave management
10. Leave approval page
11. Postman API testing

See [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) for the matching URLs.

## Known limitations

- Payroll and a general employee document library are not implemented. Leave supporting documents can be downloaded by the owning employee.
- Password-reset links are written to the development log because no mail service is configured.
- Development sessions are stored in memory unless `SESSION_STORE=mysql`. A restart signs everyone out.
- Login rate limiting is in memory for the current process.
- Firefox was not installed on the verification machine.
- Attendance and leave service coverage is lower than the other services because some report and calendar branches are not executed by the current unit tests.
- Hosted production deployment has not been performed.

## Future improvements

- Email delivery for password resets and leave decisions
- Payroll and employee document pages
- Shared session and rate-limit storage for multiple Node processes
- Broader unit coverage for attendance reports, calendars, and leave review branches
- Automated browser tests for Edge and Firefox

## License

ISC
