# UI/UX guidelines

These standards apply to the admin application. Use Bootstrap 5 and the shared stylesheets loaded by `public/css/admin.css`. Do not introduce a second visual system.

## Design tokens

Defined on `:root` in `public/css/design-system.css`:

| Token | Value | Use |
| --- | --- | --- |
| `--primary` | `#2563eb` | Primary actions and active navigation |
| `--sidebar` | `#0f172a` | Sidebar background |
| `--page` | `#f8fafc` | Page background |
| `--card` | `#ffffff` | Cards and panels |
| `--line` | `#e2e8f0` | Borders |
| `--text` | `#0f172a` | Body text |
| `--muted` | `#475569` | Secondary text |
| `--danger` | `#b91c1c` | Errors and required markers |
| `--radius` | `12px` | Cards |
| `--sidebar-width` | `264px` | Desktop sidebar |
| `--navbar-height` | `64px` | Top bar |
| `--control-height` | `42px` | Inputs and selects |
| `--form-width` | `920px` | Narrow form pages |
| `--font` | Segoe UI, system-ui, sans-serif | Application type |

## Layout

- Desktop sidebar is 264px and collapsible. Below 992px it becomes an offcanvas menu.
- Navbar minimum height is 64px and holds the menu button, current page title, profile, and logout.
- Main content uses the remaining width with 24px padding. Small phones use a 12px inset.
- Forms that need a readable measure use `.page-form`.
- Cards, filters, and forms use CSS Grid or Flexbox. Avoid fixed pixel widths on page sections.
- Tables sit in `.table-responsive`. Grid children use `min-width: 0` so a wide table scrolls inside the card.
- Do not assign arbitrary fixed widths and heights to every element.

## Breakpoints

| Name | Width | Behavior |
| --- | ---: | --- |
| Small mobile | 320px | Single column, compact navbar, calendar counts hidden |
| Mobile | 390px | Offcanvas sidebar, stacked filters |
| Tablet | 768px | Two-column forms from 768px, offcanvas sidebar below 992px |
| Laptop | 1366px | Persistent sidebar, two-column charts from 992px |
| Desktop | 1920px | Four statistic cards from 1400px |

Required verification sizes: 1920x1080, 1366x768, 768x1024, 390x844, 320x568.

## Components

- Statistic cards share one height and icon treatment.
- Forms use labels, required asterisks, 42px controls, and inline invalid feedback.
- Buttons stay compact. Primary actions use the primary color.
- Status values use Bootstrap badges.
- Add, edit, and view actions on listing pages open Bootstrap modals. Delete asks for confirmation in the shared modal.
- Modal forms submit with fetch. Validation errors stay inside the open modal. A successful save reloads the listing and keeps the current filters.
- Use `modal-sm` for short confirmations, `modal-lg` for ordinary forms, and `modal-xl` for the employee form.
- Focus states use a 2px primary outline.

## Authentication pages

Login uses the same colors and radius as the admin shell. The card is centered in the viewport. Required fields are marked. Session-expired and signed-out notices appear above the form.

## Accessibility

- Every form control has a visible label.
- Icon-only buttons have accessible names, including Toggle menu and Close menu.
- Images that show a person use the person's name as alt text.
- Keyboard users can reach navigation, forms, and modal buttons.
- Error messages name the field or the rule that failed.

## Do not use

- Extra gradients or decorative animation
- Oversized buttons
- A second color palette on one module
- Page-level horizontal scrolling
