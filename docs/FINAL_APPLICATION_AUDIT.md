# Final application audit

Inspection date: 23 December 2026.

This audit covers the existing Employee Management System. Working modules were reviewed in place. The project was not recreated.

## Project structure

The application uses Express, EJS, MySQL, and a service layer.

| Area | Location |
| --- | --- |
| HTTP app | `app.js`, `server.js` |
| Config | `config/` |
| Routes | `routes/` |
| Controllers | `controllers/` |
| Services | `services/` |
| Models | `models/` |
| Middleware | `middleware/` |
| Views | `views/` |
| Static files | `public/` |
| Schema and seed | `database/` |
| Tests | `tests/`, `scripts/test-*.js` |

`package.json` uses Node's built-in test runner and Supertest. Jest and Vitest are not installed. Playwright is the browser test runner.

## Pages inspected

Authentication: login, logout notice, session-expired notice.

Dashboard: statistics, charts, recent employees, recent leave, attendance summary.

Employees: list, create, details, edit, attendance history, leave history.

Departments: list, create, details, edit.

Designations: list, create, details, edit.

Attendance: dashboard, mark, records, details, edit, calendar, reports.

Leave: dashboard, create, requests, details, approval, balances, calendar, reports.

Also reviewed: home page, profile, settings, 403, 404, and 500.

That is 34 rendered screens plus shared layouts and partials.

## What already worked

- Admin login regenerates the session id and stores only id, name, email, and role.
- Logout destroys the server session and clears `ems.sid`.
- Admin page routers call `requireRole('admin', 'super_admin')`.
- `/api` and `/api/v1` require a signed-in admin, except login and health.
- HTML forms check `_csrf`.
- Employee, department, designation, attendance, leave, and balance writes use transactions where a multi-step change is required.
- Unique emails, department names, designation names, and attendance dates are enforced in services and in MySQL.
- Deletes that would remove related history are refused.
- Parameterized SQL is used in the models.

## Problems found and fixed

### Authentication and browser history

1. Authenticated HTML and login responses did not send `Cache-Control: no-store`. `middleware/noCache.js` now applies `no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Expires: 0` to `/admin`, `/api`, and `/api/v1`.
2. `requireAuth` redirected every guest to `/admin/login`. A leftover `ems.sid` cookie now redirects to `/admin/login?expired=1`.
3. Pages restored from the back-forward cache now reload, so a stale dashboard document is replaced by a fresh server check.
4. Server-side checks were already present. Browser history is not treated as an authentication mechanism.

### UI and responsive layout

1. Shared CSS tokens now cover color, spacing, radius, type, sidebar width, navbar height, and control height.
2. Login uses the same tokens as the admin shell.
3. Delete, approval, and attendance save confirmations use a Bootstrap dialog.
4. Dashboard date inputs and small-screen content widths were tightened.
5. Calendar cells shrink on phones.
6. Tables stay in `table-responsive` wrappers. Grid children now use `min-width: 0` so a wide table cannot expand the page.
7. Required fields are marked. Invalid admin forms keep the submitted values and show field errors.
8. Employee photos have alt text.
9. Swagger or OpenAPI is not implemented. API notes live in `docs/API_DOCUMENTATION.md`.

### CRUD and validation

1. Attendance admin updates now validate status, check-in, and check-out before the service runs.
2. Attendance service updates merge the stored times with a partial payload, so a check-out earlier than the stored check-in is rejected.
3. Leave create and edit forms show required markers and field errors.
4. Success redirects happen only after the service write succeeds.

### Tests

- Isolated unit tests cover middleware, utilities, services, and the employee controller.
- HTTP tests cover session protection, API CRUD, models, and admin HTML forms.
- Playwright covers login, CRUD, logout, Back and Forward, and the five required viewports.
- Coverage is generated with `node --experimental-test-coverage`.

## Security notes that remain by design

- Development sessions use the memory store unless `SESSION_STORE=mysql`.
- Login rate limiting is in memory for the current process.
- `npm audit` still reports moderate Nodemon/`minimatch` advisories. `npm audit fix --force` was not used.

## Verification

- Guest requests to protected admin pages redirect to login.
- After logout, Back returns to login and does not show dashboard content.
- A signed-in admin who opens `/admin/login` is sent to the dashboard.
- Playwright reported 12 passed tests on 23 December 2026.
- Browser checks on the development server confirmed login, dashboard, employee and department lists, attendance calendar, leave balances, mobile menu, logout, and Back after logout.
