require('dotenv').config();

const { pool } = require('../config/database');

const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const failures = [];

function check(name, condition, detail) {
  if (condition) {
    console.log(`PASS ${name}`);
    return;
  }

  failures.push(name);
  console.error(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
}

function updateJar(jar, response) {
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];

  cookies.forEach((cookie) => {
    const [pair] = cookie.split(';');
    const index = pair.indexOf('=');
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    const expired = /expires=thu, 01 jan 1970/i.test(cookie) || /max-age=0/i.test(cookie);

    if (!value || expired) {
      delete jar[name];
    } else {
      jar[name] = value;
    }
  });
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

async function request(method, path, { jar, body, headers = {}, redirect = 'manual' } = {}) {
  const requestHeaders = { ...headers };

  if (jar && Object.keys(jar).length) {
    requestHeaders.Cookie = cookieHeader(jar);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    redirect,
    headers: requestHeaders,
    body: body ? new URLSearchParams(body) : undefined
  });

  if (jar) {
    updateJar(jar, response);
  }

  const text = await response.text();
  return { status: response.status, text, headers: response.headers };
}

function csrfFrom(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : '';
}

async function waitForLogin() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      const response = await request('GET', '/admin/login');
      if (response.status === 200 && response.text.includes('Admin sign in')) {
        return;
      }
    } catch (error) {
      // The server may still be restarting.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error('Login page did not become ready. Start the server with npm run dev.');
}

async function login(jar, email, password) {
  const page = await request('GET', '/admin/login', { jar });
  return request('POST', '/admin/login', {
    jar,
    body: { email, password, _csrf: csrfFrom(page.text) }
  });
}

async function main() {
  await waitForLogin();

  const [latestEmployee] = await pool.query(
    `SELECT employee_code, first_name
     FROM employees
     ORDER BY created_at DESC, id DESC
     LIMIT 1`
  );
  const [stats] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM employees) AS totalEmployees,
       (SELECT COUNT(*) FROM employees WHERE employment_status = 'Active') AS activeEmployees,
       (SELECT COUNT(*) FROM employees WHERE employment_status = 'Inactive') AS inactiveEmployees,
       (SELECT COUNT(*) FROM departments) AS totalDepartments,
       (SELECT COUNT(*) FROM designations) AS totalDesignations,
       (SELECT COUNT(*) FROM leave_requests WHERE status = 'Pending') AS pendingLeaves,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = CURDATE() AND status = 'Present') AS presentToday,
       (SELECT COUNT(*) FROM attendance WHERE attendance_date = CURDATE() AND status = 'Absent') AS absentToday`
  );
  const expected = stats[0];

  const guest = await request('GET', '/admin/dashboard');
  check('guest dashboard redirects', guest.status === 302 && guest.headers.get('location') === '/admin/login');
  const guestStats = await request('GET', '/admin/dashboard/statistics');
  check('guest statistics redirect', guestStats.status === 302 && guestStats.headers.get('location') === '/admin/login');

  const jar = {};
  const signedIn = await login(jar, 'admin@ems.local', 'Admin@12345');
  check('admin login reaches dashboard', signedIn.status === 302 && signedIn.headers.get('location') === '/admin/dashboard');

  const dashboard = await request('GET', '/admin/dashboard', { jar });
  check('dashboard welcome', dashboard.status === 200 && dashboard.text.includes('Welcome back, System Admin'));
  check('dashboard shows admin email', dashboard.text.includes('admin@ems.local'));
  check('dashboard hides admin management', !dashboard.text.includes('Admin management'));
  check('sidebar links', dashboard.text.includes('/admin/employees') && dashboard.text.includes('/admin/leaves'));
  check(
    'statistic cards match database',
    ['totalEmployees', 'activeEmployees', 'inactiveEmployees', 'totalDepartments', 'totalDesignations', 'presentToday', 'absentToday', 'pendingLeaves']
      .every((key) => dashboard.text.includes(`<strong>${Number(expected[key])}</strong>`))
  );
  check(
    'recent employee from database',
    dashboard.text.includes(latestEmployee[0].first_name) && dashboard.text.includes(latestEmployee[0].employee_code)
  );
  check('recent leave from database', dashboard.text.includes('Annual') || dashboard.text.includes('Sick') || dashboard.text.includes('No leave requests'));
  check('chart payload present', dashboard.text.includes('application/json') && dashboard.text.includes('chart.js'));

  const statistics = await request('GET', '/admin/dashboard/statistics', {
    jar,
    headers: { Accept: 'application/json' }
  });
  const statisticsJson = JSON.parse(statistics.text);
  check(
    'statistics route matches database',
    statistics.status === 200 &&
      statisticsJson.success === true &&
      statisticsJson.data.totalEmployees === Number(expected.totalEmployees) &&
      statisticsJson.data.pendingLeaves === Number(expected.pendingLeaves) &&
      statisticsJson.data.presentToday === Number(expected.presentToday) &&
      statisticsJson.data.absentToday === Number(expected.absentToday)
  );

  const employeeChart = await request('GET', '/admin/dashboard/employee-chart', {
    jar,
    headers: { Accept: 'application/json' }
  });
  const employeeJson = JSON.parse(employeeChart.text);
  check(
    'employee chart route',
    employeeChart.status === 200 &&
      employeeJson.data.departments.labels.length > 0 &&
      employeeJson.data.status.values.reduce((sum, value) => sum + value, 0) === Number(expected.totalEmployees) &&
      employeeJson.data.joining.labels.length === 12
  );

  const attendanceChart = await request('GET', '/admin/dashboard/attendance-chart?from=2026-12-01&to=2026-12-09', {
    jar,
    headers: { Accept: 'application/json' }
  });
  const attendanceJson = JSON.parse(attendanceChart.text);
  const attendanceTotal = attendanceJson.data.attendance.values.reduce((sum, value) => sum + value, 0);
  const [attendanceRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM attendance WHERE attendance_date BETWEEN ? AND ?`,
    ['2026-12-01', '2026-12-09']
  );
  check(
    'attendance chart matches database',
    attendanceChart.status === 200 && attendanceTotal === Number(attendanceRows[0].total)
  );

  const badRange = await request('GET', '/admin/dashboard/attendance-chart?from=2026-12-10&to=2026-12-01', {
    jar,
    headers: { Accept: 'application/json' }
  });
  check('invalid attendance range', badRange.status === 422 && badRange.text.includes('start date'));

  const employeesPage = await request('GET', '/admin/employees', { jar });
  check('employee nav is protected and renders', employeesPage.status === 200 && employeesPage.text.includes('Employee management'));
  const forbidden = await request('GET', '/admin/settings', { jar });
  check('admin cannot open settings', forbidden.status === 403);

  const profile = await request('GET', '/admin/profile', { jar });
  check('profile shows role without a hash', profile.status === 200 && profile.text.includes('admin') && !profile.text.includes('$2'));
  const signedInApi = await request('GET', '/api/departments', { jar, headers: { Accept: 'application/json' } });
  check('department api works for a signed-in admin', signedInApi.status === 200 && signedInApi.text.includes('"success":true'));

  const loggedOut = await request('POST', '/admin/logout', {
    jar,
    body: { _csrf: csrfFrom(dashboard.text) }
  });
  check('logout still redirects', loggedOut.status === 302 && loggedOut.headers.get('location') === '/admin/login?loggedOut=1');
  const afterLogout = await request('GET', '/admin/dashboard', { jar });
  check('dashboard blocked after logout', afterLogout.status === 302);

  const health = await request('GET', '/health');
  check('health still works', health.status === 200 && health.text.includes('Server is running'));
  const api = await fetch(`${baseUrl}/api/departments`, { headers: { Accept: 'application/json' } });
  const apiJson = await api.json();
  check('department api rejects a missing session', api.status === 401 && apiJson.success === false);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await pool.end();
    } catch (error) {
      console.error(error.message);
    }

    if (failures.length || process.exitCode) {
      console.error(`\n${failures.length} check(s) failed.`);
      process.exit(1);
    }

    console.log('\nAll dashboard checks passed.');
  });
