const { test, expect } = require('@playwright/test');

async function signIn(page) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('admin@ems.local');
  await page.getByLabel('Password').fill('Admin@12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function confirmDelete(page) {
  await expect(page.getByRole('heading', { name: 'Delete record' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm Delete' }).click();
}

async function confirmAction(page) {
  await expect(page.getByRole('heading', { name: 'Please confirm' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
}

test('guest cannot open protected admin pages', async ({ page }) => {
  const paths = [
    '/admin/dashboard',
    '/admin/employees',
    '/admin/departments',
    '/admin/designations',
    '/admin/attendance',
    '/admin/leaves'
  ];

  for (const path of paths) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
  }
});

test('login, protected pages, logout, and browser history', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/employees');
  await expect(page.getByRole('heading', { name: 'Employee management' })).toBeVisible();
  await page.goto('/admin/attendance');
  await expect(page.getByRole('heading', { name: 'Attendance' })).toBeVisible();
  await page.goto('/admin/leaves');
  await expect(page.getByRole('heading', { name: 'Leave management' })).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).first().click();
  await expect(page).toHaveURL(/\/admin\/login/);

  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
  await expect(page.getByText('Welcome back')).toHaveCount(0);

  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
  await expect(page.getByText('Welcome back')).toHaveCount(0);

  await page.goto('/admin/employees');
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('signed-in admin cannot reopen the login page from history', async ({ page }) => {
  await page.goto('/admin/login');
  await signIn(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
});

test('admin can open CRUD modals and keep invalid form values', async ({ page }) => {
  await signIn(page);

  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add employee' }).click();
  const employeeModal = page.locator('#employeeFormModal');
  await expect(employeeModal.getByRole('heading', { name: 'Add employee' })).toBeVisible();
  await employeeModal.getByLabel('Last name').fill('Browser');
  await employeeModal.getByRole('button', { name: 'Save employee' }).click();
  await expect(employeeModal.getByLabel('Last name')).toHaveValue('Browser');
  await employeeModal.getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/admin/departments');
  await expect(page.getByRole('heading', { name: 'Department management' })).toBeVisible();
  await page.getByRole('button', { name: 'Add department' }).click();
  await expect(page.locator('#departmentFormModal').getByRole('heading', { name: 'Add department' })).toBeVisible();
  await page.locator('#departmentFormModal').getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/admin/designations');
  await expect(page.getByRole('heading', { name: 'Designation management' })).toBeVisible();
  await page.getByRole('button', { name: 'Add designation' }).click();
  await expect(page.locator('#designationFormModal').getByRole('heading', { name: 'Add designation' })).toBeVisible();
  await page.locator('#designationFormModal').getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/admin/attendance/mark');
  await expect(page.getByRole('heading', { name: 'Mark attendance' })).toBeVisible();

  await page.goto('/admin/leaves/requests');
  await page.getByRole('button', { name: 'Add leave' }).click();
  const leaveModal = page.locator('#leaveFormModal');
  await expect(leaveModal.getByRole('heading', { name: 'Add leave' })).toBeVisible();
  await leaveModal.getByLabel('Reason').fill('Need a day');
  await leaveModal.getByRole('button', { name: 'Submit request' }).click();
  await expect(leaveModal.getByLabel('Reason')).toHaveValue('Need a day');
});

test('admin can create, update, and delete a department', async ({ page }) => {
  const name = `Browser Dept ${Date.now()}`;
  await signIn(page);
  await page.goto('/admin/departments');
  await page.getByRole('button', { name: 'Add department' }).click();
  const modal = page.locator('#departmentFormModal');
  await modal.getByLabel('Department name').fill(name);
  await modal.getByLabel('Description').fill('Created in the browser test');
  await modal.getByRole('button', { name: 'Save department' }).click();
  await expect(page.getByText(`${name} was added.`)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Department management' })).toBeVisible();
  await page.getByLabel('Search').fill(name);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name })).toBeVisible();

  const row = page.locator('tr', { hasText: name });
  await row.getByRole('button', { name: 'View' }).click();
  await expect(page.locator('#departmentViewModal').getByText('Created in the browser test')).toBeVisible();
  await page.locator('#departmentViewModal .modal-footer').getByRole('button', { name: 'Close' }).click();

  await row.getByRole('button', { name: 'Edit' }).click();
  const editModal = page.locator('#departmentFormModal');
  await expect(editModal.getByLabel('Department name')).toHaveValue(name);
  await editModal.getByLabel('Description').fill('Updated in the browser test');
  await editModal.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Department details were saved.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Department management' })).toBeVisible();
  await page.getByLabel('Search').fill(name);
  await page.getByRole('button', { name: 'Apply' }).click();

  await page.locator('tr', { hasText: name }).getByRole('button', { name: 'View' }).click();
  await expect(page.locator('#departmentViewModal').getByText('Updated in the browser test')).toBeVisible();
  await page.locator('#departmentViewModal .modal-footer').getByRole('button', { name: 'Close' }).click();

  await page.locator('tr', { hasText: name }).getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await expect(page.getByRole('heading', { name: 'Department management' })).toBeVisible();
  await expect(page.getByRole('button', { name })).toHaveCount(0);
});

test('admin can create, update, and delete a designation and employee', async ({ page }) => {
  const stamp = Date.now();
  const role = `Browser Role ${stamp}`;
  const email = `browser.employee.${stamp}@ems.local`;
  await signIn(page);

  await page.goto('/admin/designations');
  await page.getByRole('button', { name: 'Add designation' }).click();
  const designationModal = page.locator('#designationFormModal');
  await designationModal.getByLabel('Designation name').fill(role);
  await designationModal.getByLabel('Department').selectOption({ label: 'Engineering' });
  await designationModal.getByLabel('Description').fill('Created in the browser test');
  await designationModal.getByRole('button', { name: 'Save designation' }).click();
  await expect(page.getByText(`${role} was added.`)).toBeVisible();
  await page.getByLabel('Search').fill(role);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: role })).toBeVisible();

  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add employee' }).click();
  const employeeModal = page.locator('#employeeFormModal');
  await employeeModal.getByLabel('First name').fill('Browser');
  await employeeModal.getByLabel('Last name').fill('Employee');
  await employeeModal.getByLabel('Gender').selectOption('Female');
  await employeeModal.getByLabel('Date of birth').fill('1993-04-04');
  await employeeModal.locator('#emp_address').fill('9 Browser Lane');
  await employeeModal.getByLabel('Email address').fill(email);
  await employeeModal.getByLabel('Phone number').fill('9000000088');
  await employeeModal.getByLabel('Department').selectOption({ label: 'Engineering' });
  await expect(employeeModal.getByLabel('Designation').locator('option', { hasText: role })).toHaveCount(1);
  await employeeModal.getByLabel('Designation').selectOption({ label: role });
  await employeeModal.getByLabel('Joining date').fill('2026-03-01');
  await employeeModal.getByLabel('Salary').fill('45000');
  await employeeModal.getByRole('button', { name: 'Save employee' }).click();
  await expect(page.getByText('was added.')).toBeVisible();
  await page.getByLabel('Search').fill(email);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: 'Browser Employee' })).toBeVisible();

  const employeeRow = page.locator('tr', { hasText: email });
  await employeeRow.getByRole('button', { name: 'View' }).click();
  await expect(page.locator('#employeeViewModal').getByText(email)).toBeVisible();
  await page.locator('#employeeViewModal .modal-footer').getByRole('button', { name: 'Close' }).click();

  await employeeRow.getByRole('button', { name: 'Edit' }).click();
  const editEmployee = page.locator('#employeeFormModal');
  await expect(editEmployee.getByLabel('Email address')).toHaveValue(email);
  await editEmployee.getByLabel('Salary').fill('47000');
  await editEmployee.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Employee details were saved.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Employee management' })).toBeVisible();
  await page.getByLabel('Search').fill(email);
  await page.getByRole('button', { name: 'Apply' }).click();

  await page.locator('tr', { hasText: email }).getByRole('button', { name: 'View' }).click();
  await expect(page.locator('#employeeViewModal').getByText('47000.00')).toBeVisible();
  await page.locator('#employeeViewModal .modal-footer').getByRole('button', { name: 'Close' }).click();

  await page.locator('tr', { hasText: email }).getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await expect(page.getByRole('heading', { name: 'Employee management' })).toBeVisible();

  await page.goto('/admin/designations');
  await page.getByLabel('Search').fill(role);
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.locator('tr', { hasText: role }).getByRole('button', { name: 'Delete' }).click();
  await confirmDelete(page);
  await expect(page.getByRole('heading', { name: 'Designation management' })).toBeVisible();
});

test('admin can add attendance and approve leave from listing modals', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/attendance/mark?date=2026-12-10');
  await expect(page.getByRole('heading', { name: 'Mark attendance' })).toBeVisible();
  await page.getByLabel('Mark Priya Sharma').check();
  const row = page.locator('tr', { hasText: 'Priya Sharma' });
  await row.locator('[data-status]').selectOption('Present');
  await row.locator('[data-in]').fill('09:00');
  await row.locator('[data-out]').fill('18:00');
  await page.getByRole('button', { name: 'Save attendance' }).click();
  await confirmAction(page);
  await expect(page.getByRole('heading', { name: 'Attendance' })).toBeVisible();

  await page.goto('/admin/attendance/records');
  await page.getByRole('button', { name: 'Add attendance' }).click();
  const attendanceModal = page.locator('#attendanceFormModal');
  await attendanceModal.getByLabel('Employee').selectOption({ index: 1 });
  const attendanceDay = `2025-04-${String((Date.now() % 27) + 1).padStart(2, '0')}`;
  await attendanceModal.getByLabel('Attendance date').fill(attendanceDay);
  await attendanceModal.getByLabel('Attendance status').selectOption('Present');
  await attendanceModal.getByLabel('Check-in time').fill('09:05');
  await attendanceModal.getByLabel('Check-out time').fill('18:00');
  await attendanceModal.getByRole('button', { name: 'Save attendance' }).click();
  await expect(page.getByText('Attendance record was added.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Attendance records' })).toBeVisible();

  await page.goto('/admin/leaves/requests');
  await page.getByRole('button', { name: 'Add leave' }).click();
  const leaveModal = page.locator('#leaveFormModal');
  await leaveModal.getByLabel('Employee').selectOption({ index: 1 });
  await leaveModal.getByLabel('Leave type').selectOption('Casual Leave');
  const leaveDay = `2027-08-${String((Date.now() % 27) + 1).padStart(2, '0')}`;
  const leaveReason = `Browser leave request ${Date.now()}`;
  await leaveModal.getByLabel('Start date').fill(leaveDay);
  await leaveModal.getByLabel('End date').fill(leaveDay);
  await leaveModal.getByLabel('Reason').fill(leaveReason);
  await leaveModal.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('Leave request was submitted.')).toBeVisible();
  await expect(page.getByText(leaveReason)).toBeVisible();

  const leaveRow = page.locator('tr', { hasText: leaveReason });
  await leaveRow.getByRole('button', { name: 'View' }).click();
  await expect(page.locator('#leaveViewModal').getByText(leaveReason)).toBeVisible();
  await page.locator('#leaveViewModal').getByRole('button', { name: 'Approve' }).click();
  await page.locator('#leaveReviewModal').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Leave request was approved.')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.badge', { hasText: 'Approved' }).first()).toBeVisible();
});

const viewports = [
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'small-mobile', width: 320, height: 568 }
];

const pages = [
  { path: '/admin/dashboard', heading: /Welcome back/ },
  { path: '/admin/employees', heading: 'Employee management' },
  { path: '/admin/departments', heading: 'Department management' },
  { path: '/admin/designations', heading: 'Designation management' },
  { path: '/admin/attendance', heading: 'Attendance' },
  { path: '/admin/attendance/records', heading: 'Attendance records' },
  { path: '/admin/leaves', heading: 'Leave management' },
  { path: '/admin/leaves/requests', heading: 'Leave requests' }
];

for (const viewport of viewports) {
  test(`admin pages remain usable at ${viewport.name} ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await signIn(page);

    if (viewport.width < 992) {
      await expect(page.getByRole('button', { name: 'Toggle menu' })).toBeVisible();
      await page.getByRole('button', { name: 'Toggle menu' }).click();
      await expect(page.getByRole('link', { name: 'Employee management', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Close menu' }).click();
    } else {
      await expect(page.getByRole('link', { name: 'Employee management', exact: true })).toBeVisible();
    }

    for (const item of pages) {
      await page.goto(item.path);
      await expect(page.getByRole('heading', { name: item.heading, level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    await page.goto('/admin/employees');
    await page.getByRole('button', { name: 'Add employee' }).click();
    await expect(page.locator('#employeeFormModal')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.locator('#employeeFormModal').getByRole('button', { name: 'Cancel' }).click();
  });
}
