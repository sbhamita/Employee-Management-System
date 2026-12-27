# Modal CRUD redesign report

The admin application now keeps each module on its listing page. Add, edit, and view happen in Bootstrap 5 modals. Delete uses the shared confirmation modal. The Node.js, Express, EJS, MySQL, MVC, and service-layer architecture is unchanged.

## Existing UI problems

- Create, edit, and detail screens were separate pages, so every record action left the listing.
- Search, filters, and the current page were easy to lose after a save.
- Validation errors appeared only after a full page render on the form screen.
- Delete used the same confirmation dialog as other actions, with a generic title.
- Employee, department, designation, attendance, and leave forms did not share one modal pattern.

## Pages redesigned

| Module | Listing page | Modal operations |
| --- | --- | --- |
| Employees | `/admin/employees` | Add, edit, view, delete confirmation |
| Departments | `/admin/departments` | Add, edit, view, delete confirmation |
| Designations | `/admin/designations` | Add, edit, view, delete confirmation |
| Attendance | `/admin/attendance/records` | Add, edit, view. Bulk marking stays on `/admin/attendance/mark` |
| Leave | `/admin/leaves/requests` | Add, edit pending requests, view, approve, reject |

Dashboard and leave-dashboard shortcuts now open the listing with `?modal=create`. Direct create, edit, and show routes still render their original pages so existing scripts, bookmarks, and HTML tests keep working. Normal listing navigation no longer uses those pages.

## Shared design system

`public/css/admin.css` now imports `public/css/modals.css`. Tokens already defined in `public/css/design-system.css` still control color, type, spacing, sidebar width, header height, and control height. Modal-specific values:

| Token | Value |
| --- | --- |
| `--modal-radius` | `14px` |
| `--sidebar-width` | `264px` |
| `--navbar-height` | `64px` |
| `--control-height` | `42px` |

Modals use a white surface, a 1px border, and a light shadow. Long forms keep the header and footer visible while the body scrolls.

## Width and height

Authenticated pages still share `views/layouts/admin-layout.ejs`. Content uses the remaining width after the 264px sidebar. Tables scroll inside `.table-responsive`. Modal dialogs use Bootstrap sizes:

- `modal-sm` is reserved for short confirmations.
- Department, designation, attendance, and leave forms use `modal-lg`.
- Employee add, edit, and view use `modal-xl`.

## Modal architecture

- Shared markup lives in `views/partials/modals/`.
- `public/js/modal-manager.js` opens Bootstrap modals, fills forms, and submits them with `fetch`.
- `public/js/form-validation.js` runs HTML5 checks and writes server errors next to the matching fields.
- Module scripts are `public/js/employees.js`, `departments.js`, `designations.js`, `attendance.js`, and `leaves.js`.
- A modal request sends `Accept: application/json` and `X-Requested-With: XMLHttpRequest`.
- Requests without a selected file use URL-encoded form data so the existing body parser and CSRF check still see `_csrf`.
- Requests with a selected profile image or leave document use `FormData`, which the existing Multer middleware already parses.
- `utils/modalResponse.js` returns JSON success or field errors. Controllers keep the old HTML render and redirect when the request is not a modal request.

## Workflows

1. Add opens an empty modal on the listing page.
2. Edit loads the record from the existing show or edit route as JSON and fills the form.
3. View loads the same record into a read-only modal.
4. Client validation runs before the request.
5. Server validation uses the existing express-validator rules and service methods.
6. A failed validation leaves the modal open and shows the returned errors.
7. A successful write stores a flash message and reloads the current listing URL, so search, filters, and pagination stay in place.
8. Delete opens the confirmation modal, names the record, and posts to the existing delete route.

Department records do not have a department code. Designation records do not have a status. Those fields are not shown.

Attendance single-record create uses the existing `attendanceService.create` through `POST /admin/attendance`. Leave edits for pending requests use the existing `leaveService.update` through `POST /admin/leaves/:id/update`. The edit form does not change leave status. Approval and rejection still use the existing review routes and leave-balance rules.

## Validation

- Required fields are marked and checked in the browser before submit.
- Duplicate clicks are ignored while a request is in flight.
- Backend errors such as duplicate names, overlapping leave, invalid times, and blocked deletes are returned as JSON and shown in the modal or as a flash message after reload.
- A missing or mismatched CSRF token returns JSON `403` for modal requests and the existing HTML forbidden page for ordinary form posts.
- The modal stays open when validation fails. Entered values remain in the form.

## Responsive checks

Checked in the browser at desktop, 390x844, and 320x568, and through Playwright at 1920x1080, 1366x768, 768x1024, 390x844, and 320x568.

- The employee modal stacks to one column on small screens.
- The modal header and footer stay reachable while the body scrolls.
- Listing pages do not create horizontal page overflow. Wide tables scroll inside their cards.
- Below 992px the sidebar becomes the existing off-canvas menu.

## Regression results

| Suite | Result |
| --- | --- |
| `npm run test:unit` | 61 passed |
| `npm run test:api` | 46 passed |
| Playwright modal CRUD, auth, and viewport tests | Passed after the form-encoding fix |

Commands:

```text
npm test
npm run test:e2e
npm start
```

The development server runs at `http://localhost:3000`. Sign in with the seeded admin account from the project environment notes. Playwright starts its own server on port `3001` against `employee_management_test`.

## Remaining limitations

- Direct create, edit, and show URLs still exist for compatibility. They are not linked from the listing tables.
- Attendance and leave do not have admin delete actions because the existing admin workflows do not expose one.
- Leave edit is available only while the request is pending.
- Bulk attendance marking remains a dedicated page because it edits many employees at once.
- Modal success reloads the current listing instead of patching one table row.
