# Employee Management System API

Base URL for local development: `http://localhost:3000`

The documented API is versioned at `/api/v1`. The older `/api` prefix still works and uses the same controllers. Both prefixes require a signed-in admin session. New clients should use `/api/v1`.

## Authentication

The API uses the same admin session as the dashboard. It does not use JWT.

1. `POST /api/v1/auth/login` with JSON `{ "email", "password" }`.
2. The server sets the `ems.sid` session cookie.
3. Send that cookie on later `/api/v1` requests.
4. `GET /api/v1/auth/me` returns the signed-in admin.
5. `POST /api/v1/auth/logout` clears the session.

In Postman, enable cookie handling, run Login, then run the other requests. The collection stores the cookie automatically.

`/api/v1` requests other than login and `GET /api/v1/health` require a signed-in `admin` or `super_admin`. `/api` requires the same session. A missing session returns `401`. A signed-in account without the required role returns `403`. After 5 failed passwords the account is locked for 15 minutes. The login response stays `Invalid email or password`.

JSON API requests do not send the browser CSRF field. Admin HTML forms still require `_csrf`. The session cookie is `HttpOnly` and `SameSite=Lax`.

Passwords and password hashes are never returned. Login is rate limited. Failed attempts return `429`.

Optional: set `CORS_ORIGIN` in `.env` to one allowed browser origin. Leave it unset when the API is called from the same site or from Postman.

## Headers

```http
Accept: application/json
Content-Type: application/json
```

## Response shape

Success:

```json
{
  "success": true,
  "message": "Employees retrieved successfully",
  "data": [],
  "meta": {
    "page": 1,
    "currentPage": 1,
    "limit": 10,
    "total": 6,
    "totalRecords": 6,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

`page`, `limit`, `total`, and `totalPages` are kept so older clients still work. `currentPage`, `totalRecords`, `hasNextPage`, and `hasPreviousPage` are the version 1 names.

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "email", "message": "A valid email address is required" }
  ]
}
```

## Pagination and filters

| Parameter | Meaning |
| --- | --- |
| `page` | Page number, starting at 1 |
| `limit` | Page size, from 1 to 100 |
| `search` | Name, email, employee code, or phone, depending on the module |
| `sort` or `sortBy` | Sort field |
| `order` | `asc` or `desc` |
| `status` | Module status. Employee status also accepts `active` or `inactive` |
| `department_id` | Department filter |
| `designation_id` | Designation filter |
| `start_date`, `end_date`, `from`, `to` | Date range |

Department and designation lists still return every matching row when `page`, `limit`, `sort`, and `sortBy` are omitted. That keeps the existing `/api/departments` and `/api/designations` responses unchanged. Send `page` or `limit` to receive a page.

## Endpoints

All `/api/v1` endpoints below, except login, require the session cookie.

### Authentication

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/api/v1/auth/login` | No |
| POST | `/api/v1/auth/logout` | Yes |
| GET | `/api/v1/auth/me` | Yes |

### Employees

| Method | Path |
| --- | --- |
| GET | `/api/v1/employees` |
| GET | `/api/v1/employees/:id` |
| POST | `/api/v1/employees` |
| PUT | `/api/v1/employees/:id` |
| DELETE | `/api/v1/employees/:id` |

Delete is refused while attendance or leave rows exist. Those history rows are not removed.

### Departments and designations

| Method | Path |
| --- | --- |
| GET, POST | `/api/v1/departments` |
| GET, PUT, DELETE | `/api/v1/departments/:id` |
| GET, POST | `/api/v1/designations` |
| GET, PUT, DELETE | `/api/v1/designations/:id` |

A department delete is refused while employees or designations remain. A designation delete is refused while employees hold it.

### Attendance

| Method | Path |
| --- | --- |
| GET, POST | `/api/v1/attendance` |
| GET, PUT, DELETE | `/api/v1/attendance/:id` |

Filters include `employee_id`, `attendance_date`, `start_date`, `end_date`, `department_id`, and `status`. One employee can have only one row per date. Check-in is required for Present and Half Day. Check-out cannot be earlier than check-in.

### Leaves

| Method | Path |
| --- | --- |
| GET, POST | `/api/v1/leaves` |
| GET | `/api/v1/leaves/balances` |
| GET, PUT, DELETE | `/api/v1/leaves/:id` |
| PATCH | `/api/v1/leaves/:id/approve` |
| PATCH | `/api/v1/leaves/:id/reject` |
| PATCH | `/api/v1/leaves/:id/status` |

The server calculates `total_days`. Overlapping pending or approved dates return `409`. Approve and reject work only on a pending request. Reject requires `admin_remarks` or `reason`. Balances accept `year`, `employee_id`, and `leave_type`.

`PATCH /api/v1/leaves/:id/status` remains for older clients.

### Dashboard

| Method | Path |
| --- | --- |
| GET | `/api/v1/dashboard/statistics` |
| GET | `/api/v1/dashboard/attendance-chart?from=YYYY-MM-DD&to=YYYY-MM-DD` |

`GET /api/v1/dashboard/statistics` returns live counts: `totalEmployees`, `activeEmployees`, `inactiveEmployees`, `totalDepartments`, `totalDesignations`, `presentToday`, `absentToday`, and `pendingLeaves`. Present and absent counts use today's attendance rows.

## Status codes

| Code | When |
| --- | --- |
| 200 | Read, update, or delete succeeded |
| 201 | Record created |
| 401 | Not signed in, or login failed |
| 403 | Signed in, but the role is not allowed |
| 404 | Record or route not found |
| 409 | Duplicate value, overlapping leave, or a delete blocked by related rows |
| 422 | Validation failed |
| 429 | Too many login attempts |
| 500 | Unexpected server error. Production responses do not include a stack trace |

## Example

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "admin@ems.local", "password": "Admin@12345" }
```

```http
GET /api/v1/employees?page=1&limit=10&search=john&department_id=2&status=active&sortBy=created_at&order=DESC
```

`created_at` is not an employee sort field. Use `joining_date`, `name`, or `id`.
