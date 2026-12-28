# Employee authentication

Employees sign in with an employee code or registered email and a password. They can also register from the React portal. New registrations stay pending until an administrator approves them.

## Account activation

Self-registration creates a pending account. An administrator can also activate portal access from the employee detail page, or with:

```powershell
$env:EMPLOYEE_EMAIL = "priya.sharma@ems.local"
$env:EMPLOYEE_PASSWORD = "choose-a-strong-password"
npm run employee:activate
```

The password is stored only as a bcrypt hash. Seeded local employees use `Employee@12345` after `database/seed.sql` or `npm run db:employee-portal`.

## Registration

`POST /api/v1/employee/auth/register` creates or links a pending portal account. See [EMPLOYEE_REGISTRATION_GUIDE.md](EMPLOYEE_REGISTRATION_GUIDE.md).

## Login flow

1. The portal requests `GET /api/v1/employee/auth/csrf`.
2. The portal posts the identifier and password with `X-CSRF-Token`.
3. Express verifies the bcrypt hash, account status, and employment status.
4. A correct password on a pending, rejected, disabled, or inactive account is refused with a specific message.
5. The session ID is regenerated and `req.session.employee` is stored.
6. The portal loads `/employee/dashboard`.

Failed logins use the same lockout settings as admin login. Password hashes are never returned to the browser.

## Password recovery

`POST /api/v1/employee/auth/forgot-password` always returns the same message. A matching active account receives a time-limited token. Only the SHA-256 hash of that token is stored.

In development, the reset link is written to the server log because no mail service is configured. Production must deliver that link through a private mail channel and must not log the raw token.

`POST /api/v1/employee/auth/reset-password` accepts the token and a strong password, then invalidates the token and the current session.

## Logout

Logout destroys the server session and clears the `ems.sid` cookie. Protected APIs then return `401`.
