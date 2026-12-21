# Security audit

Audit date: 21 December 2026. Scope: the Employee Management System after Phases 1 through 10, then the Phase 11 fixes.

This document records findings, fixes, and how each fix was checked. It does not claim that the application is free of risk.

## Summary

| Area | Result after Phase 11 |
| --- | --- |
| Authentication | Session login, bcrypt, regenerated session id, lockout, rate limit |
| Authorization | Admin pages and both API prefixes require a signed-in `admin` or `super_admin` |
| Injection | Queries use bound parameters. Search text is escaped for `LIKE` |
| XSS | EJS `<%= %>` escapes output. Chart JSON escapes `<` |
| CSRF | HTML forms require `_csrf`. JSON APIs rely on the `SameSite=Lax` session cookie |
| Uploads | Extension, MIME type, size, and file signature are checked. Profile images require a session |
| Sessions | HttpOnly cookie, Secure in production, MySQL store in production |
| Errors | Production responses hide stack traces and SQL text |
| Dependencies | Direct `mysql2` is current. Nested `mysql2` under `express-mysql-session` is overridden |

## Findings

### 1. Unauthenticated compatibility API

- Vulnerability: Unauthorized API access and insecure direct object references. `/api/employees` and the other `/api` routes returned employee, attendance, and leave data without a session.
- Affected: `routes/apiRoutes.js`, `scripts/test-*.js`, `public/js/employee-form.js`
- Risk: High
- Recommended solution: Require the same admin session on `/api` that `/api/v1` already required. Keep the route paths and JSON shape.
- Implemented fix: `routes/apiRoutes.js` now uses `requireApiRole('admin', 'super_admin')`. The employee form fetch sends the same-origin session cookie. Existing scripts sign in before calling `/api`.
- Verification: `GET /api/employees` without a cookie returns `401`. The same request after login returns `200`. Covered by `tests/api-v1.test.js`, `tests/security.test.js`, and `npm run api:test`.

### 2. Profile images served without a session

- Vulnerability: Sensitive information exposure. Anyone who knew or guessed `/uploads/employees/<file>` could download a profile picture.
- Affected: `app.js`, `public/uploads/employees`
- Risk: Medium
- Recommended solution: Require a signed-in admin before serving uploaded profile images.
- Implemented fix: Session middleware now runs before static files. `/uploads` uses `requireUploadSession`.
- Verification: An anonymous `GET /uploads/employees/missing.png` returns `401`. A signed-in admin can still load images on employee pages.

### 3. Weak password rules for new admins

- Vulnerability: Weak password policy. `createAdmin` accepted any password of 8 characters.
- Affected: `services/authService.js`, `scripts/create-admin.js`
- Risk: Medium
- Recommended solution: Require length and character variety for new passwords. Leave existing hashes valid so current admins can still sign in.
- Implemented fix: New passwords must be 10 to 200 characters and include upper case, lower case, a number, and a symbol. The seeded development password `Admin@12345` already meets that rule. Login still accepts an existing password that was stored earlier.
- Verification: `npm run auth:test` creates admins with passwords that include `Aa1!`. A short password is rejected by `createAdmin`.

### 4. No account lockout

- Vulnerability: Brute-force login attempts. The app limited attempts by IP, but a single account was not locked.
- Affected: `services/authService.js`, `models/Admin.js`, `admins`
- Risk: Medium
- Recommended solution: Count failed passwords per account, add a short delay, and lock the account after repeated failures.
- Implemented fix: After 5 failed passwords the account is locked for 15 minutes. Failed attempts add a short delay. The login response stays `Invalid email or password`. Migration `database/migrations/003_security_hardening.sql` adds `failed_login_attempts` and `locked_until`.
- Verification: Failed login tests still receive `401`. A locked account cannot sign in until `locked_until` passes. Successful login clears the counter.

### 5. Compatibility and health responses

- Vulnerability: Health checks reported only that the process was running.
- Affected: `app.js`
- Risk: Low
- Recommended solution: Report database availability without connection details.
- Implemented fix: `GET /health` and `GET /api/v1/health` return application and database status. Credentials are omitted.
- Verification: Both routes return `database: up` while MySQL is available, and the JSON does not contain a password.

### 6. Session storage in development

- Vulnerability: In-memory sessions are lost on restart and are not shared across processes.
- Affected: `config/session.js`
- Risk: Low in local development, higher if that store were used in production
- Recommended solution: Keep the MySQL store in production. Allow `SESSION_STORE=mysql` in development when a persistent store is needed.
- Implemented fix: Production still uses `express-mysql-session`. Development stays in memory unless `SESSION_STORE=mysql`.
- Verification: `npm run auth:test` still checks that a production process builds the MySQL store.

### 7. CSRF on browser forms and JSON APIs

- Vulnerability: Cross-site request forgery against cookie-authenticated browser forms.
- Affected: `middleware/csrf.js`, admin POST routes
- Risk: Medium for HTML forms
- Recommended solution: Keep synchronizer tokens on HTML forms. Do not require the HTML `_csrf` field on JSON API clients. Rely on `SameSite=Lax` and same-site cookies for the API.
- Implemented fix: Existing CSRF checks remain on admin forms. API documentation records that JSON requests do not send `_csrf`.
- Verification: `POST /admin/employees` without `_csrf` returns `403`. API login and later JSON calls use the session cookie only.

### 8. SQL injection and XSS

- Vulnerability: Injection or script execution if user input were concatenated into SQL or rendered unescaped.
- Affected: models, EJS views
- Risk: High if present
- Recommended solution: Keep bound parameters and escaped output.
- Implemented fix: No query was found that concatenates request values into SQL. Sort columns come from allow-lists. Views use `<%= %>`. Chart JSON escapes `<`.
- Verification: `tests/security.test.js` searches with `' OR 1=1 --` and stores `<script>alert(1)</script>` as a first name. The list page shows the escaped text.

### 9. File uploads

- Vulnerability: Executable or mismatched uploads.
- Affected: `middleware/uploadEmployeeImage.js`, `middleware/uploadLeaveDocument.js`
- Risk: Medium
- Recommended solution: Check extension, MIME type, size, and file signature. Store a generated file name.
- Implemented fix: Those checks were already present. Phase 11 adds session protection for profile images. Leave documents stay outside `public/` and download only through an authenticated route.
- Verification: Uploading `shell.exe` to the employee form is rejected.

### 10. Error handling and secrets

- Vulnerability: Stack traces, SQL text, or environment values in responses or logs.
- Affected: `middleware/errorHandler.js`, `server.js`
- Risk: Medium
- Recommended solution: Hide internal details in production. Do not log passwords or secrets.
- Implemented fix: Production error pages and JSON errors use a generic message. The logger redacts password, cookie, and secret fields. Startup validation refuses a missing or placeholder production `SESSION_SECRET`.
- Verification: API error bodies contain `success`, `message`, and `errors`. Health and login responses do not include hashes.

### 11. Dependency advisories

- Vulnerability: `express-mysql-session` depended on `mysql2@3.10.2`, which is affected by GHSA-3f6p-5ww8-9rcr and GHSA-rgwj-5xj2-c3m3. `nodemon` depends on an older `minimatch`.
- Affected: `package.json`, `package-lock.json`
- Risk: High for the nested `mysql2` advisory if a malicious MySQL server can force a cleartext password exchange. Moderate for the development-only `nodemon` advisory.
- Recommended solution: Override the nested `mysql2` to the patched direct version. Do not downgrade `express-mysql-session` to 2.x. Do not run `npm audit fix --force`.
- Implemented fix: `package.json` overrides `mysql2` to `^3.26.1`. `nodemon` remains a development dependency and is not used by `npm start`.
- Verification: after the override, `npm audit` no longer reports the nested `mysql2` advisory. Two moderate `minimatch` advisories remain through the development-only `nodemon` package. `npm audit fix --force` would install `nodemon@3.1.11`, which is a downgrade, so that change was not applied. `npm start` does not load `nodemon`.

## Permission matrix

The existing roles are `admin` and `super_admin`.

| Module | Super Admin | Admin |
| --- | --- | --- |
| Dashboard | Full access | Full access |
| Employees | Manage | Manage |
| Departments | Manage | Manage |
| Designations | Manage | Manage |
| Attendance | Manage | Manage |
| Leaves | Approve and reject | Approve and reject |
| Admin settings | View admin list | Denied |

Role values come from the server session. Request bodies cannot change the signed-in role.

## Residual risks

- Development still uses a local `.env` secret. Production must replace it with a unique value of at least 32 characters.
- The seeded development admin password is documented for local use. Change it before any shared deployment.
- JSON APIs do not use CSRF tokens. A browser on another site cannot read the `SameSite=Lax` cookie on a cross-site POST, but a future cross-site frontend would need an explicit CORS and CSRF design.
- `nodemon` is used only for local `npm run dev`.
