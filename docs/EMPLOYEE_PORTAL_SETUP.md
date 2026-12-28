# Employee portal setup

## Prerequisites

- Node.js 18 or newer
- MySQL with the existing `employee_management` database
- The admin application dependencies installed at the repository root

## Database

Fresh install: import `database/schema.sql` and `database/seed.sql`.

Existing install:

```powershell
npm run db:employee-portal
```

That command adds portal columns and tables without dropping current rows. It also adds the `Rejected` account status and the optional attendance-correction attachment column. In development it also activates the seeded local employee accounts that do not yet have a password.

## Backend

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Admin dashboard: [http://localhost:3000](http://localhost:3000)

Registration review: [http://localhost:3000/admin/employees/registrations](http://localhost:3000/admin/employees/registrations)

## React portal

```powershell
cd employee-portal
Copy-Item .env.example .env
npm install
npm run dev
```

Employee portal: [http://localhost:5173](http://localhost:5173)

Registration: [http://localhost:5173/register](http://localhost:5173/register)

Local development sign-in after seed import:

- Employee: `priya.sharma@ems.local` or `EMP001`
- Password: `Employee@12345`

## Environment

Backend `.env` keeps MySQL credentials and `SESSION_SECRET`.

Portal `.env`:

```env
VITE_API_BASE_URL=/api/v1
```

Vite proxies `/api` to the Express server. Production should set `CORS_ORIGIN` to the exact portal origin and serve the built files from `employee-portal/dist`.

## Production notes

- Set `NODE_ENV=production`.
- Use a unique `SESSION_SECRET` of at least 32 characters.
- Set `CORS_ORIGIN` to one trusted portal origin.
- Set cookie `Secure` through the existing production session settings.
- Deliver password-reset links by email. Do not log raw tokens.
