# Test results

Recorded on 21 December 2026 against the local development database `employee_management` and the automated test database `employee_management_test`.

## Automated commands

| Command | Result |
| --- | --- |
| `npm test` | Passed. 21 tests, 0 failed. |
| `npm run test:api` | Same suite as `npm test`. Passed. |
| `npm run db:test` | Passed. Eight tables and the seed admin row were present. |
| `npm run api:test` | Passed. |
| `npm run dashboard:test` | Passed, including present-today and absent-today cards. |
| `npm run employee:test` | Passed, including profile image upload. |
| `npm run org:test` | Passed, including blocked department and designation deletes. |
| `npm run attendance:test` | Passed, including duplicate dates, reports, and CSV export. |
| `npm run leave:test` | Passed, including approval, rejection, balances, and overlap checks. |
| `npm run auth:test` | Passed earlier in this verification cycle. It was not re-run in the final pass because it uses up the in-memory login rate limit. |
| `npm audit` | Exit code 1. Two moderate `minimatch` advisories through Nodemon. `npm audit fix --force` was not run. |

Missing scripts: none of the commands requested for this phase were absent. `npm test` and `npm run test:api` run the same automated suite.

## End-to-end workflows

### Workflow 1: Admin authentication

| Step | Result |
| --- | --- |
| Open `/admin/login` | Passed |
| Sign in with the local development admin | Passed |
| Open the dashboard | Passed |
| Open employees, departments, designations, attendance, and leave pages | Passed |
| Log out | Passed. Redirected to `/admin/login?loggedOut=1`. |
| Open `/admin/dashboard` after logout | Passed. Redirected to `/admin/login`. |

### Workflow 2: Employee management

Covered by `npm run employee:test` and the browser list, create form, and search pages.

| Step | Result |
| --- | --- |
| Department and designation exist for assignment | Passed |
| Add employee and upload a profile image | Passed in `employee:test` |
| View, edit, and search | Passed in `employee:test` |
| Confirm the saved row in MySQL | Passed in `employee:test` |

The browser pass opened the employee list and the create form. It did not create a second permanent employee in the development database.

### Workflow 3: Attendance management

| Step | Result |
| --- | --- |
| Open the attendance dashboard | Passed |
| Mark and update attendance | Passed in `attendance:test` |
| Filter records by date `2026-12-01` | Passed in the browser. Six seeded rows were shown. |
| Employee history and reports | Passed in `attendance:test` |

### Workflow 4: Leave management

| Step | Result |
| --- | --- |
| Open leave dashboard and pending requests | Passed. Two pending rows were listed. |
| Open a pending request | Passed. Request 31 showed Approve and Reject. |
| Approve, balance change, history, and reports | Passed in `leave:test` |

The browser pass opened the approval page. It did not approve the seeded pending request, so the development totals stayed unchanged.

### Workflow 5: REST API testing

| Step | Result |
| --- | --- |
| Authentication, employee CRUD, departments, designations, attendance, leave, dashboard | Passed in `npm test` and `npm run api:test` |
| Validation errors | Passed |
| Unauthorized access | Passed. `GET /api/v1/employees` without a session returned 401. |
| Response structure | Passed in the version 1 suite |

## Database integrity

| Case | Result |
| --- | --- |
| Duplicate employee email | Passed. API and employee tests returned 409. |
| Duplicate department name | Passed. |
| Invalid designation department | Passed. |
| Invalid employee references | Passed. Missing employee returned 404. |
| Duplicate attendance records | Passed. |
| Invalid leave date ranges | Passed. |
| Overlapping approved or pending leave | Passed. |
| Department deletion with associated employees | Passed. Delete was refused. |
| Designation deletion with assigned employees | Passed. Delete was refused. |

Schema review confirmed primary keys, foreign keys, unique keys, and the attendance unique pair `(employee_id, attendance_date)`.

## Responsive and browser checks

| Check | Result |
| --- | --- |
| Chromium admin pages at desktop and laptop width | Passed |
| Tablet width 768px | Passed. Sidebar used the offcanvas menu. |
| Mobile width 390px | Passed. Cards stacked, filters stacked, employee table scrolled inside the card. |
| Mobile sidebar open and close | Passed |
| Google Chrome installed | Yes. The signed-in Chromium verification browser covered login, dashboard, modules, logout, and responsive widths. A separate headless Chrome dump hung and was stopped. |
| Microsoft Edge installed | Yes. Edge rendered the login page and the signed-in dashboard, including the eight statistic cards and the department and status charts. |
| Mozilla Firefox | Not installed. Pending verification. |

## Dashboard figures observed in the browser

On the development database during this pass:

- Total employees: 7
- Active employees: 6
- Inactive employees: 1
- Departments: 4
- Designations: 7
- Present today: 0
- Absent today: 0
- Pending leave: 2

Those counts matched the cards and `npm run dashboard:test`.
