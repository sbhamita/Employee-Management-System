# Testing report

Recorded on 23 December 2026.

## Framework

The project uses Node's built-in test runner. Jest and Vitest are not installed.

- Unit tests mock model dependencies where the service allows it.
- HTTP and integration tests use Supertest against `employee_management_test`.
- Browser tests use Playwright Chromium.

HTTP tests run with `--test-concurrency=1` because they share the test database.

## Commands

```bash
npm run test:unit
npm run test:api
npm run test:coverage
npx playwright install chromium
npm run test:e2e
npm test
```

`npm test` runs unit tests and then the HTTP suite. Playwright starts its own server on port 3001 after rebuilding the test database.

## Results

| Suite | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Unit (`npm run test:unit`) | 61 | 61 | 0 | 0 |
| HTTP and integration (`npm run test:api`) | 46 | 46 | 0 | 0 |
| Coverage run (`npm run test:coverage`) | 107 | 107 | 0 | 0 |
| Playwright (`npm run test:e2e`) | 12 | 12 | 0 | 0 |

The coverage run includes the unit files and the HTTP files, so its 107 tests are the 61 unit tests plus the 46 HTTP tests.

## Coverage

Node's coverage report measures lines, branches, and functions. It does not print a separate statements column.

| Metric | All files |
| --- | ---: |
| Lines | 82.33% |
| Branches | 73.09% |
| Functions | 84.79% |

Selected files:

| File | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| `middleware/authMiddleware.js` | 100.00 | 100.00 | 100.00 |
| `middleware/csrf.js` | 100.00 | 92.86 | 100.00 |
| `middleware/noCache.js` | 100.00 | 100.00 | 100.00 |
| `middleware/roleMiddleware.js` | 100.00 | 100.00 | 100.00 |
| `services/dashboardService.js` | 96.91 | 89.47 | 100.00 |
| `services/departmentService.js` | 93.26 | 87.88 | 100.00 |
| `services/designationService.js` | 91.92 | 72.22 | 100.00 |
| `services/employeeService.js` | 83.81 | 72.73 | 92.86 |
| `services/leaveBalanceService.js` | 87.08 | 72.00 | 91.67 |
| `services/leaveService.js` | 66.05 | 53.85 | 70.27 |
| `services/attendanceService.js` | 62.04 | 39.42 | 70.00 |

Overall line and function coverage are above 80%. Attendance and leave services still have report, calendar, and some review branches that the current tests do not execute. Those paths were checked through page renders, CSV exports, and Playwright workflows, but they remain the main coverage gap.

## What the suites cover

- Models: seeded reads, missing rows, unique lookups, leave balances.
- Services: duplicate prevention, missing records, blocked deletes, leave overlap, balance checks, attendance time rules.
- Controllers: employee 404, delete success, blocked delete.
- Middleware: `requireAuth`, `requireGuest`, roles, CSRF, no-cache, API auth, error handler.
- Authentication: login, logout, session reuse after logout, expired cookie, guest access, signed-in login redirect.
- CRUD: employees, departments, designations, attendance, leave, including HTML forms and API writes.
- Browser: login, protected pages, CRUD, logout, Back, Forward, and viewports 1920x1080, 1366x768, 768x1024, 390x844, and 320x568.

## Fixes applied during testing

- `asyncHandler` now returns the promise so controller tests can wait for flash writes.
- Attendance updates reject a check-out earlier than the stored check-in.
- HTTP tests run sequentially against the shared test database.
- `scripts/prepare-test-db.js` now refuses only a test database named `employee_management`, so Playwright can set `DB_NAME=employee_management_test`.
- Dashboard grid children use `min-width: 0` after Playwright found page overflow at 390px and 320px.

## Known issues

- Attendance and leave service branch coverage is below 80%.
- Admin HTML controllers still have untested error branches.
- Firefox was not installed on the verification machine.
- Development sessions are stored in memory unless `SESSION_STORE=mysql`.
