# UI/UX redesign report

Inspection and redesign date: 24 December 2026.

This redesign standardizes the existing Employee Management System. The application stayed on Node.js, Express.js, EJS, Bootstrap 5, and vanilla JavaScript. Routes, form field names, authentication, and business rules were preserved.

## Existing design issues

The previous admin shell was already shared, but several layout problems remained:

- Authenticated pages used a centered `1180px` column, so large screens left unused space on both sides.
- Page titles started at different visual positions because content width was capped and centered.
- The login card sat near the top of the page, with a large empty area below it.
- The header showed the product name and did not show the current page or breadcrumbs.
- Sidebar inactive labels used muted gray on a dark teal background.
- Dashboard charts used the old teal palette, and doughnut legends crowded the chart area.
- Employee table rows changed height when names or dates wrapped.
- The employee list duplicated pagination markup instead of using the shared pager.
- The employee form kept department, designation, salary, and status in one employment block.
- Home, 404, and 500 pages used a separate teal stylesheet.

## Pages reviewed

| Area | Pages |
| --- | --- |
| Authentication | Login, 403 |
| Dashboard | `/admin/dashboard` |
| Employees | List, create, edit, profile, attendance history, leave history |
| Departments | List, create, edit, details |
| Designations | List, create, edit, details |
| Attendance | Dashboard, mark, records, details, edit, calendar, reports |
| Leave | Dashboard, apply, requests, details, balances, calendar, reports |
| Account | Profile, admin management |
| Public and errors | Home, 404, 500 |

## Global design system

Shared values live in `public/css/design-system.css` and are loaded through `public/css/admin.css`.

| Token | Value | Use |
| --- | --- | --- |
| `--primary` | `#2f4acb` | Actions, active navigation, links |
| `--primary-strong` | `#243aa3` | Hover and active primary buttons |
| `--sidebar` | `#172033` | Sidebar background |
| `--page` | `#f4f6fb` | Page background |
| `--card` | `#ffffff` | Cards and panels |
| `--text` | `#1b2430` | Body text |
| `--muted` | `#5b6775` | Secondary text |
| `--success` | `#18794e` | Success states |
| `--warning` | `#9a6700` | Warning states |
| `--danger` | `#b42318` | Errors and required markers |
| `--line` | `#e2e8f0` | Borders |
| `--radius` | `12px` | Cards and modals |
| `--sidebar-width` | `264px` | Desktop sidebar |
| `--navbar-height` | `64px` | Top bar |
| `--control-height` | `42px` | Inputs and selects |
| `--form-width` | `920px` | Narrow form pages |
| `--font` | Segoe UI, system-ui, sans-serif | Application type |

## Standardized dimensions and spacing

- Desktop sidebar is `264px` and full viewport height. Below `992px` it becomes an offcanvas menu.
- Header minimum height is `64px`.
- Main content uses the remaining width with `24px` padding. Small phones use `12px`.
- Page titles, breadcrumbs, cards, tables, and filters share the same left edge.
- Forms that need a readable measure use `.page-form` at `min(920px, 100%)`.
- Statistic cards in a row share an `88px` minimum height.
- Inputs and selects use a `42px` minimum height.
- Tables keep nowrap cells and scroll inside `.table-responsive`.

## Shared EJS components

The authenticated layout now includes:

- `views/partials/head.ejs`
- `views/partials/sidebar.ejs`
- `views/partials/header.ejs` and `views/partials/navbar.ejs`
- `views/partials/breadcrumbs.ejs`
- `views/partials/flash-messages.ejs`
- `views/partials/pager.ejs`
- `views/partials/empty-state.ejs`
- `views/partials/delete-modal.ejs`
- `views/partials/footer.ejs`
- `views/partials/scripts.ejs`

`views/partials/alerts.ejs` still exists and includes the flash-message partial.

## CSS changes

`public/css/admin.css` now imports:

- `design-system.css`
- `layout.css`
- `components.css`
- `forms.css`
- `tables.css`
- `dashboard.css`
- `auth.css`
- `responsive.css`

`public/css/style.css` imports the same design tokens for the home and error pages.

## Page changes

- Login is centered in the viewport, with the product mark, show/hide password, remember-me, and the existing sign-in fields.
- The header shows the current page title and the profile menu.
- Breadcrumbs show Dashboard and the current module.
- The dashboard keeps live MySQL metrics and adds quick actions for employee, attendance, leave, and reports.
- Chart.js uses the indigo palette and resizes inside a `300px` chart box.
- Employee forms are grouped into personal, contact, employment, department and designation, salary and status, and profile image.
- Employee listing uses the shared pager.
- Department, designation, attendance, and leave forms use the same control height, labels, and button row.

## Responsive improvements

Verified in the browser at 1920x1080, 1366x768, 768x1024, 390x844, and 320x568.

- Desktop and laptop keep the persistent sidebar and full remaining content width.
- Tablet and phone hide the sidebar until Toggle menu opens the offcanvas panel.
- Filters stack on small screens.
- Wide tables scroll inside their cards. Page-level horizontal overflow measured `0` on the inspected screens.
- Login at 320x568 fits without a horizontal or vertical scrollbar when no notice is shown.

## Browser testing results

| Page | Width | Height | Alignment | Responsive | Status |
| --- | --- | --- | --- | --- | --- |
| Login | Pass | Pass | Pass | Pass | Verified |
| Dashboard | Pass | Pass | Pass | Pass | Verified |
| Employees | Pass | Pass | Pass | Pass | Verified |
| Departments | Pass | Pass | Pass | Pass | Verified |
| Designations | Pass | Pass | Pass | Pass | Verified |
| Attendance | Pass | Pass | Pass | Pass | Verified |
| Leaves | Pass | Pass | Pass | Pass | Verified |

Measured examples:

- Dashboard at 1920px: sidebar `264px`, content starts at `264px`, heading starts at `288px`, statistic cards all `88px`, page overflow `0`.
- Employee list at 1920px: heading starts at `288px`, table rows all `66px`, page overflow `0`.
- Add employee at 1920px: form width `920px`, form and heading share left `288px`, controls all `42px`.
- Employee list at 1366px: page overflow `0`, table scrolls inside its container.
- Dashboard at 768px and 320px: page overflow `0`.

## Functional regression

- `npm test`: 61 unit tests passed, 46 HTTP tests passed.
- `npm run test:e2e`: 12 Playwright tests passed, including the five required viewports.
- Login, logout, dashboard, CRUD screens, attendance marking, leave approval, and protected-route history checks still passed.

## Remaining limitations

- There is no notification inbox. The header keeps the profile menu and logout.
- Sidebar labels stay as the existing module names, such as Employee management, so current tests and bookmarks keep working.
- A signed-out notice on a 320px login screen can still require a short vertical scroll.
- Wide tables on phones still need horizontal scrolling inside the table card so columns stay readable.
- Firefox and Edge were not used for this visual pass. Playwright ran in Chromium.
