# Employee portal architecture

The Employee Management System has two user interfaces that share one Express backend and one MySQL database.

## Surfaces

| Surface | Stack | Users |
| --- | --- | --- |
| Admin dashboard | Existing EJS, Bootstrap 5, Express sessions | Administrators |
| Employee portal | React, Vite, Bootstrap 5 | Employees |
| REST API | Express `/api/v1` and `/api/v1/employee` | Both portals and API clients |
| Database | MySQL `employee_management` | Shared records |

The admin application stays in the repository root. The React application lives in `employee-portal/` and is built and started separately.

## Request flow

1. The employee portal calls `/api/v1/employee/...`.
2. In local development, Vite proxies `/api` to `http://localhost:3000`.
3. Express authenticates the employee from the server session, not from an employee ID in the request body.
4. Services read and write the existing employee, attendance, leave, and balance tables.

## Session separation

- Admin sessions store `req.session.admin`.
- Employee sessions store `req.session.employee`.
- Admin APIs still require `requireApiAuth` / `requireApiRole`.
- Employee APIs require `requireEmployeeAuth`.
- An admin session cannot open employee APIs.
- An employee session cannot open admin pages or admin APIs.

## Registration and persistence

Employees register in the React portal. Registration links to an existing employee row when the employee ID and email match, or creates one employee row when the person is new. The portal account stays `Pending` until an administrator approves it from **Portal registrations**.

The existing `employees` table stores portal login columns, including `Pending`, `Active`, `Rejected`, and `Disabled`. New tables store password-reset hashes, employee notifications, and attendance correction requests. Leave requests can be `Cancelled`.

Payroll and a general document library are not part of the current schema. Those portal sections are reserved for a later phase. Leave supporting documents and attendance correction attachments can be downloaded through authenticated endpoints.
