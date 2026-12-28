# Employee registration guide

Employees register from the React portal at `/register`. Administrators do not have a public registration page.

## Workflow

1. The employee submits personal, contact, employment, and account details.
2. Express validates the request, hashes the password with bcrypt, and never returns the hash.
3. If the employee ID and email match an existing `employees` row, the portal account is linked to that row.
4. If no matching employee exists, a new employee row and portal account are created in one transaction.
5. The account status is `Pending`. The employee cannot sign in yet.
6. An administrator opens **Portal registrations** in the admin panel and approves or rejects the request.
7. Approval sets the account to `Active` and notifies the employee. Rejection sets `Rejected`.

## Duplicate prevention

- An existing email without the assigned employee ID is rejected.
- An employee ID that does not match the registered email is rejected.
- An active account that already has a password is told to sign in.
- A pending registration can be submitted again with the same employee ID and email. The existing employee row is reused.

New self-registered employees receive the next `EMP###` code, salary `0`, today's joining date, and employment status `Active`. Salary, department, and designation stay under administrator control after approval.

## Admin review

- Queue: `GET /admin/employees/registrations`
- Approve or reject: `POST /admin/employees/registrations/:id/review`
- The employee detail page also shows approve and reject actions for a pending portal registration.

## Login after registration

A correct password on a pending account returns `403` with a waiting-for-approval message. Rejected, disabled, and inactive accounts cannot open protected employee pages.
