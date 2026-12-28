# Employee portal security

## Role separation

Administrators use the EJS dashboard and admin APIs. Employees use the React portal and `/api/v1/employee`. The two session keys are independent.

## Authentication controls

- bcrypt password hashes
- HTTP-only `ems.sid` cookie
- Session ID regeneration after login
- Session destruction on logout
- Login, registration, and password-reset rate limits
- Account lockout after repeated failures
- CSRF token on state-changing employee requests
- CORS limited to trusted origins
- Pending, rejected, disabled, and inactive accounts cannot sign in

## Authorization controls

- Employee identity comes from the verified session
- Profile, attendance, leave, document, and notification queries are scoped to that employee
- Employees cannot change salary, department, designation, employee code, joining date, or employment status
- Employees cannot approve leave or edit historical attendance
- Profile photos, leave documents, and correction attachments are served through authenticated endpoints
- Registration approval is limited to administrator sessions

## Data handling

- Password hashes and reset tokens are never returned by the API
- Forgot-password responses do not reveal whether an email exists
- Uploaded images and documents are type-checked and size-limited
- Authenticated API responses send no-cache headers

## Remaining operational work

Production still needs a mail provider for password-reset delivery, HTTPS, and a dedicated MySQL account. Payroll files and a general document library are not stored by the current application.
