# Employee portal testing

## Backend unit tests

```powershell
npm run test:unit
```

## Backend API and admin regression tests

```powershell
npm run test:api
```

This recreates `employee_management_test`, then runs admin API, security, HTML, and employee portal API tests, including registration, password hashing, pending login rejection, and approval.

## React tests

```powershell
npm run test:portal
```

## Browser tests

```powershell
npx playwright install chromium
npm run test:e2e
```

Playwright starts the test backend on port `3001` and the employee portal on port `5173`.

Covered employee flow:

1. Open the registration page and register a new employee
2. Confirm the account is waiting for administrator approval
3. Approve the registration in the admin panel
4. Sign in through the React portal
5. Load the dashboard
6. Open profile, attendance, and notifications
7. Apply for leave and view history
8. Log out
9. Use the browser Back button and confirm the login page is shown

Admin login and dashboard tests remain in `tests/e2e/admin.spec.js`.

## Manual checks

- Admin login still works at `/admin/login`
- An employee cannot open `/admin/dashboard`
- An admin session cannot call `/api/v1/employee/dashboard`
- One employee cannot open another employee's leave or attendance ID
- A pending registration cannot open the employee dashboard
