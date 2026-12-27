# CRUD validation report

Recorded on 23 December 2026 against `employee_management_test`.

Every create and update path validates on the server. Client `required` attributes only supplement those checks. Success messages are written after the database operation succeeds.

## Verification matrix

| Module | Create | Read | Update | Delete | Result |
| --- | --- | --- | --- | --- | --- |
| Employees | Required names, email, phone, gender, dates, address, department, designation, salary. Unique email. Code is generated. Image must be JPG, PNG, or WEBP up to 2 MB. | Valid id. Missing id returns 404. Department and designation names are joined. | Editable fields are validated. Duplicate email is refused. Department and designation must match. Existing image is kept when no file is posted. | Confirmation dialog. Blocked while attendance or leave rows exist. | Passed |
| Departments | Name required and unique. Description length limited. Status Active or Inactive. | List, details, and missing id. | Name uniqueness and existence checked. Empty update refused. | Blocked while employees or designations are linked. Transaction used. | Passed |
| Designations | Name required. Department must exist. Duplicate name in the same department refused. | List, details, and missing id. | Cannot move a designation that still has employees. Uniqueness checked in the target department. | Blocked while employees are assigned. | Passed |
| Attendance | Employee, date, status, times, and duplicate employee/date checked. Bulk mark is transactional. Future dates refused. | Records, details, history, calendar, reports, CSV. | Admin form requires status. Present and Half Day require check-in. Check-out cannot be earlier than check-in, including a partial API update. | API delete exists. Admin UI edits records. | Passed |
| Leave | Employee, type, dates, reason. End date cannot precede start date. Overlap refused. | Requests, details, history, balances, calendar, reports, CSV. | Approval checks remaining balance. Rejection requires a reason. | API delete resyncs the balance. Admin UI approves or rejects. | Passed |

## Store and update path

| Form | Method and route | Controller | Validation | Service | Success result |
| --- | --- | --- | --- | --- | --- |
| Add employee | `POST /admin/employees` | `adminEmployeeController.create` | `createRules`, upload, CSRF | `employeeService.create` | Redirect to the new employee |
| Edit employee | `POST /admin/employees/:id/update` | `adminEmployeeController.update` | `updateRules`, upload, CSRF | `employeeService.update` | Redirect to the employee |
| Add department | `POST /admin/departments` | `adminDepartmentController.create` | `createRules`, CSRF | `departmentService.create` | Redirect to the department |
| Edit department | `POST /admin/departments/:id/update` | `adminDepartmentController.update` | `createRules`, CSRF | `departmentService.update` | Redirect to the department |
| Add designation | `POST /admin/designations` | `adminDesignationController.create` | `createRules`, CSRF | `designationService.create` | Redirect to the designation |
| Edit designation | `POST /admin/designations/:id/update` | `adminDesignationController.update` | `createRules`, CSRF | `designationService.update` | Redirect to the designation |
| Mark attendance | `POST /admin/attendance/mark` | `adminAttendanceController.mark` | Service rules, CSRF | `attendanceService.markDay` | Redirect to the day summary |
| Edit attendance | `POST /admin/attendance/:id/update` | `adminAttendanceController.update` | `adminUpdateRules`, CSRF | `attendanceService.updateAdmin` | Redirect to the record |
| Apply for leave | `POST /admin/leaves` | `adminLeaveController.create` | `adminCreateRules`, upload, CSRF | `leaveService.create` | Redirect to the request |
| Approve leave | `POST /admin/leaves/:id/approve` | `adminLeaveController.approve` | `approveRules`, CSRF | `leaveService.review` | Redirect to the request |
| Reject leave | `POST /admin/leaves/:id/reject` | `adminLeaveController.reject` | `rejectRules`, CSRF | `leaveService.review` | Redirect to the request |

API create and update routes use the same services and the matching validator files.

## Integrity rules

- Parameterized SQL is used in the models.
- Multi-step writes use transactions.
- Duplicate submissions hit unique constraints or service checks and return an error.
- Unauthorized users cannot submit these forms. CSRF is required.
- Invalid forms redisplay the submitted values.
- Leave balances change only after a successful approval, rejection reversal path, or delete that resyncs used days.
- Failed operations do not flash a success message.

## Tests that exercised these paths

- `tests/crud-http.test.js`
- `tests/admin-html.test.js`
- `tests/unit/*Service.test.js`
- `tests/e2e/admin.spec.js`

`npm run test:api` passed 46 tests. Playwright CRUD tests passed for department, designation, employee, attendance, and leave.
