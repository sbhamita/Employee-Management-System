# Employee API documentation

Base path: `/api/v1/employee`

All responses use `{ success, message, data?, errors? }`. Cookie sessions are required after login. State-changing requests must send `X-CSRF-Token`.

## Authentication

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/auth/csrf` | Public |
| GET | `/auth/register-options` | Public |
| POST | `/auth/register` | Public, CSRF, rate limited |
| POST | `/auth/login` | Public, CSRF, rate limited |
| POST | `/auth/logout` | Employee, CSRF |
| GET | `/auth/me` | Employee |
| POST | `/auth/forgot-password` | Public, CSRF, rate limited |
| POST | `/auth/reset-password` | Public, CSRF, rate limited |

Login body:

```json
{ "identifier": "EMP001", "password": "Employee@12345", "remember": false }
```

Registration creates a `Pending` account. Login then returns `403` until an administrator approves it.

## Self-service

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard` | Profile summary, attendance totals, leave totals, upcoming leave, notifications |
| GET | `/profile` | Own profile without salary or password fields |
| PATCH | `/profile` | Update phone, address, and date of birth |
| POST | `/profile/photo` | Replace profile photo |
| GET | `/profile/photo` | Stream own profile photo |
| GET | `/attendance?month=YYYY-MM&status=` | Monthly history, calendar, working hours |
| GET | `/attendance/summary` | Year or month totals |
| GET | `/attendance/:id` | Own attendance record |
| POST | `/attendance/check-in` | Create today's Present record |
| POST | `/attendance/check-out` | Set today's check-out |
| POST | `/attendance/correction-request` | Ask an admin to correct a past day |
| GET | `/attendance/corrections/:id/document` | Download own correction attachment |
| GET | `/leaves` | Own leave history |
| POST | `/leaves` | Apply for leave |
| GET | `/leaves/:id` | Own leave request |
| PATCH | `/leaves/:id/cancel` | Cancel a pending request |
| GET | `/leaves/balance` | Own leave balances |
| GET | `/leaves/:id/document` | Download own supporting document |
| GET | `/notifications` | Own notifications |
| PATCH | `/notifications/:id/read` | Mark one notification read |
| PATCH | `/notifications/read-all` | Mark all notifications read |

The authenticated employee ID always comes from the session. A request for another employee's record returns `404`.

Payslips and a general document library are not implemented. Those routes are reserved for a later phase.
