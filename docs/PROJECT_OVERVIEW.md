# Employee Management System — project overview

## Introduction

The Employee Management System is an admin application for a small or mid-size organization. An authenticated administrator manages people records, departments, job titles, daily attendance, and leave from one dashboard. The same records are available through a versioned REST API.

The application is a server-rendered Node.js project. Pages are EJS templates with Bootstrap 5. Data lives in MySQL. Business rules sit in a service layer between controllers and SQL models.

## Problem statement

Employee records, attendance, and leave are often kept in separate spreadsheets. That makes it easy to create duplicate emails, mark the same person twice on one day, approve overlapping leave, or delete a department that still has staff. Administrators need one system that stores those records together, enforces the relationships, and shows current totals.

## Objectives

- Provide a maintainable Node.js and Express backend.
- Store data in a normalized MySQL database with foreign keys and unique constraints.
- Offer a responsive admin dashboard for day-to-day HR work.
- Expose REST endpoints for the same operations.
- Keep authentication, uploads, and production configuration suitable for a real deployment.

## Technology stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js 18+ |
| Server | Express.js |
| Views | EJS, Bootstrap 5, Bootstrap Icons, Chart.js |
| Database | MySQL 8, accessed with mysql2 |
| Auth | bcrypt, express-session, express-mysql-session |
| Validation and uploads | express-validator, Multer |
| Security and logging | Helmet, express-rate-limit, pino |
| Tests | Node.js test runner, Supertest, module scripts |

## System architecture

```text
Admin browser or API client
        |
        v
Express route
        |
        v
Middleware (session, role, CSRF, validation, upload)
        |
        v
Controller
        |
        v
Service (business rules)
        |
        v
Model (parameterized SQL)
        |
        v
MySQL
```

Admin pages and `/api/v1` share the same services. `/api` remains as a compatibility prefix and uses those controllers as well. Both API prefixes require a signed-in admin session.

## Database design

The schema has eight application tables:

| Table | Role |
| --- | --- |
| `admins` | Dashboard accounts. Passwords are bcrypt hashes. |
| `departments` | Organizational units. Names are unique. |
| `designations` | Job titles that belong to one department. |
| `employees` | People records, including department, designation, salary, and status. |
| `attendance` | One status per employee per calendar date. |
| `leave_requests` | Leave applications and their approval status. |
| `leave_allocations` | Annual day allowance for each deductible leave type. |
| `leave_balances` | Allocated, used, and remaining days. |

```text
departments 1 ──── * designations
departments 1 ──── * employees
designations 1 ─── * employees
employees 1 ────── * attendance
employees 1 ────── * leave_requests
employees 1 ────── * leave_balances
admins 1 ───────── * leave_requests.reviewed_by
```

Deletes that would remove related history are refused. A department with employees or designations cannot be deleted. A designation with assigned employees cannot be deleted. An employee with attendance or leave rows cannot be deleted.

## Main features

- Admin login, logout, session regeneration, role checks, CSRF protection, and login rate limiting.
- Dashboard cards for total, active, and inactive employees, departments, designations, present today, absent today, and pending leave.
- Chart.js charts for department mix, employment status, monthly joining, and attendance.
- Employee create, view, edit, delete, search, filter, pagination, and profile image upload.
- Department and designation management with employee counts and blocked unsafe deletes.
- Attendance marking, history, calendar, reports, and CSV export.
- Leave applications, approval and rejection, balances, history, calendar, reports, and CSV export.
- Versioned REST API, Postman collection, and automated tests.

## Security implementation

- Passwords are stored as bcrypt hashes. Login errors do not reveal whether the email exists.
- Sessions use an `HttpOnly`, `SameSite=Lax` cookie. Production also sets `Secure` and stores sessions in MySQL.
- HTML forms require a CSRF token. JSON API clients rely on the session cookie.
- Failed logins are rate limited. Repeated failures lock the admin account for a limited time.
- Helmet sets response headers. Production errors hide SQL text and stack traces.
- Profile images require a signed-in admin. Leave documents are stored outside the public folder.
- SQL uses bound parameters. EJS output is escaped.

See [SECURITY_AUDIT.md](SECURITY_AUDIT.md) for the Phase 11 review.

## API architecture

`/api/v1` is the documented API. Clients sign in with `POST /api/v1/auth/login`, keep the `ems.sid` cookie, and call the employee, department, designation, attendance, leave, and dashboard endpoints. Successful responses use `success`, `message`, `data`, and `meta`. Validation failures return `422` with an `errors` array.

Full endpoint notes are in [API_DOCUMENTATION.md](API_DOCUMENTATION.md). The Postman files are in `postman/`.

## Challenges and solutions

- **Shared rules for pages and APIs.** Admin forms and JSON routes call the same services, so a duplicate email or a blocked delete behaves the same way in both places.
- **Attendance bulk save.** A register save runs in one transaction. One invalid row rolls the whole save back.
- **Leave balances.** Inclusive day counts, overlap checks, and deductible leave types are calculated on the server. The client cannot post its own `total_days`.
- **Safe deletes.** Application checks run before MySQL `RESTRICT` foreign keys, so the admin sees a clear message and related rows stay.
- **Production sessions.** Development can use memory sessions. Production requires a strong `SESSION_SECRET` and the MySQL session store.

## Key technical learnings

- MVC plus a service layer keeps SQL, HTTP, and business rules in separate files.
- Unique keys and foreign keys catch mistakes that form validation alone would miss.
- Session cookies, CSRF tokens, and role middleware have to be checked on the server, not only hidden in the template.
- Dashboard figures should be queried from MySQL and compared with the same SQL in tests.
- Local XAMPP settings are useful for development and are not a production deployment plan.

## Recommended screenshots

Capture these from the running application. Do not substitute mock images.

1. Admin login — `/admin/login`
2. Admin dashboard — `/admin/dashboard`
3. Employee listing — `/admin/employees`
4. Employee creation form — `/admin/employees/create`
5. Department management — `/admin/departments`
6. Designation management — `/admin/designations`
7. Attendance dashboard — `/admin/attendance`
8. Attendance records — `/admin/attendance/records`
9. Leave management — `/admin/leaves`
10. Leave approval page — a pending request under `/admin/leaves/:id`
11. Postman API testing — login plus one employee list request from the version 1 collection

## Feature summary for a repository or portfolio

Employee Management System is a Node.js, Express, MySQL, and EJS admin application. It includes session-based admin authentication, a live dashboard, employee and organization CRUD, attendance and leave workflows, CSV reports, a versioned REST API, automated tests, and production-oriented security settings. The modules share one MySQL database and one service layer, so page actions and API actions follow the same rules.
