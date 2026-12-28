const { test, expect } = require('@playwright/test');

const portal = process.env.E2E_PORTAL_URL || 'http://127.0.0.1:5173';

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test('employee can sign in, use self-service pages, and lose access after logout', async ({ page }) => {
  await page.goto(`${portal}/login`);
  await expect(page.getByRole('heading', { name: 'Employee sign in' })).toBeVisible();
  await page.getByLabel('Employee ID or email').fill('priya.sharma@ems.local');
  await page.locator('#password').fill('Employee@12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Priya Sharma/ })).toBeVisible({ timeout: 15000 });

  await page.getByRole('link', { name: 'My Profile' }).click();
  await expect(page.getByRole('heading', { name: 'Priya Sharma' })).toBeVisible();

  await page.getByRole('link', { name: 'Attendance' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: 'Notifications' }).click();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeVisible();

  await page.getByRole('link', { name: 'Apply for Leave' }).click();
  await page.getByLabel('Start date').fill('2026-12-29');
  await page.getByLabel('End date').fill('2026-12-29');
  await page.getByLabel('Reason').fill('Family visit');
  await page.getByRole('button', { name: 'Submit application' }).click();
  await expect(page.getByRole('heading', { name: 'Leave history' })).toBeVisible();
  await expect(page.getByText('Family visit')).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'Casual Leave' })).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Employee sign in' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Employee sign in' })).toBeVisible();
});

test('employee can register, wait for admin approval, and then sign in', async ({ page }) => {
  const email = `portal.user.${Date.now()}@ems.local`;
  await page.goto(`${portal}/register`);
  await expect(page.getByRole('heading', { name: 'Employee registration' })).toBeVisible();
  await page.getByLabel('First name').fill('Meera');
  await page.getByLabel('Last name').fill('Sen');
  await page.getByLabel('Gender').selectOption('Female');
  await page.getByLabel('Date of birth').fill('1994-03-18');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Phone number').fill('9876500088');
  await page.getByLabel('Address', { exact: true }).fill('14 Lake View, Kolkata');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByLabel('Department').selectOption({ label: 'Human Resources' });
  await page.getByLabel('Designation').selectOption({ label: 'HR Executive' });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('#password').fill('Employee@12345');
  await page.getByLabel('Confirm password').fill('Employee@12345');
  await page.getByLabel('I accept the employee portal terms and conditions').check();
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText(/awaiting administrator approval/i)).toBeVisible({ timeout: 15000 });
  await page.getByRole('link', { name: 'Return to login' }).click();

  await page.goto('http://127.0.0.1:3001/admin/login');
  await page.getByLabel('Email address').fill('admin@ems.local');
  await page.getByLabel('Password').fill('Admin@12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
  await page.goto('http://127.0.0.1:3001/admin/employees/registrations');
  await expect(page.getByRole('heading', { name: 'Employee registrations' })).toBeVisible();
  await page.getByRole('row', { name: new RegExp(email) }).getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Employee registration was approved.')).toBeVisible();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();

  await page.goto(`${portal}/login`);
  await page.getByLabel('Employee ID or email').fill(email);
  await page.locator('#password').fill('Employee@12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Meera Sen/ })).toBeVisible({ timeout: 15000 });
});

test('employee portal stays usable on a small mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${portal}/login`);
  await expectNoHorizontalOverflow(page);
  await page.getByLabel('Employee ID or email').fill('EMP001');
  await page.locator('#password').fill('Employee@12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Priya Sharma/ })).toBeVisible({ timeout: 15000 });
  await expectNoHorizontalOverflow(page);
});
