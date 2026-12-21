require('dotenv').config();

const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const failures = [];
let sessionJar = null;
const created = new Set();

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

async function request(method, urlPath, { jar, body, headers = {}, redirect = 'manual' } = {}) {
  const requestHeaders = { ...headers };
  const cookies = jar || sessionJar;

  if (cookies && Object.keys(cookies).length) {
    requestHeaders.Cookie = cookieHeader(cookies);
  }

  let payload;

  if (body) {
    requestHeaders['Content-Type'] = 'application/x-www-form-urlencoded';
    payload = new URLSearchParams(body);
  }

  const response = await fetch(`${baseUrl}${urlPath}`, {
    method,
    redirect,
    headers: requestHeaders,
    body: payload
  });

  if (jar) {
    updateJar(jar, response);
  } else if (sessionJar) {
    updateJar(sessionJar, response);
  }

  const text = await response.text();
  let parsed = null;

  if ((response.headers.get('content-type') || '').includes('application/json') || urlPath.startsWith('/api/')) {
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      parsed = null;
    }
  }

  return { status: response.status, text, json: parsed, headers: response.headers };
}

function csrfFrom(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : '';
}

function stat(html, name) {
  const match = html.match(new RegExp(`data-stat="${name}">([^<]+)`));
  return match ? match[1] : '';
}

function isoToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function plusDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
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

async function login(jar) {
  const page = await request('GET', '/admin/login', { jar });
  return request('POST', '/admin/login', {
    jar,
    body: { email: 'admin@ems.local', password: 'Admin@12345', _csrf: csrfFrom(page.text) }
  });
}

async function remember(employeeId, date) {
  const listed = await request('GET', `/api/attendance?employee_id=${employeeId}&attendance_date=${date}&limit=20`);
  (listed.json.data || []).forEach((row) => created.add(row.id));
  return listed.json.data || [];
}

async function cleanup() {
  for (const id of created) {
    try {
      await request('DELETE', `/api/attendance/${id}`);
    } catch (error) {
      console.error(`Cleanup could not delete attendance ${id}`);
    }
  }
}

function markFields(id, fields) {
  return {
    [`entries[e${id}][mark]`]: '1',
    [`entries[e${id}][status]`]: fields.status,
    [`entries[e${id}][check_in]`]: fields.check_in || '',
    [`entries[e${id}][check_out]`]: fields.check_out || '',
    [`entries[e${id}][remarks]`]: fields.remarks || ''
  };
}

async function main() {
  await waitForLogin();
  const guest = await request('GET', '/admin/attendance');
  const guestExport = await request('GET', '/admin/attendance/reports/export?type=daily&date=2026-12-01');
  check('guest attendance redirects to login', guest.status === 302 && guest.headers.get('location') === '/admin/login');
  check('guest export redirects to login', guestExport.status === 302 && guestExport.headers.get('location') === '/admin/login');

  const jar = {};
  const signedIn = await login(jar);
  sessionJar = jar;
  check('admin can sign in', signedIn.status === 302);

  const employees = await request('GET', '/api/employees?limit=100');
  const people = employees.json.data;
  const rahul = people.find((row) => row.first_name === 'Rahul');
  const ananya = people.find((row) => row.first_name === 'Ananya');
  const priya = people.find((row) => row.first_name === 'Priya');
  const arjun = people.find((row) => row.first_name === 'Arjun');
  const engineering = people.find((row) => row.department_name === 'Engineering');

  const dayRows = await request('GET', '/api/attendance?attendance_date=2026-12-01&limit=100');
  const rows = dayRows.json.data;
  const present = rows.filter((row) => row.status === 'Present').length;
  const absent = rows.filter((row) => row.status === 'Absent').length;
  const leave = rows.filter((row) => row.status === 'Leave').length;
  const late = rows.filter((row) => (
    (row.status === 'Present' || row.status === 'Half Day') && row.check_in > '09:30:00'
  )).length;
  const attended = present + rows.filter((row) => row.status === 'Half Day').length * 0.5;
  const percentage = Math.round((attended / employees.json.meta.total) * 1000) / 10;
  const board = await request('GET', '/admin/attendance?date=2026-12-01', { jar });
  check(
    'dashboard counts come from attendance rows',
    board.status === 200 &&
      board.text.includes('Daily summary') &&
      board.text.includes('Arjun') &&
      stat(board.text, 'total') === String(employees.json.meta.total) &&
      stat(board.text, 'present') === String(present) &&
      stat(board.text, 'absent') === String(absent) &&
      stat(board.text, 'leave') === String(leave) &&
      stat(board.text, 'late') === String(late) &&
      stat(board.text, 'percentage') === `${percentage}%`
  );

  const markPage = await request('GET', '/admin/attendance/mark?date=2026-12-03', { jar });
  const single = await request('POST', '/admin/attendance/mark', {
    jar,
    body: {
      _csrf: csrfFrom(markPage.text),
      attendance_date: '2026-12-03',
      ...markFields(rahul.id, {
        status: 'Present',
        check_in: '09:05',
        check_out: '18:00',
        remarks: 'Phase 8 single mark'
      })
    }
  });
  const singleRows = await remember(rahul.id, '2026-12-03');
  const singleView = await request('GET', single.headers.get('location'), { jar });
  check(
    'mark attendance for one employee',
    single.status === 302 &&
      singleRows.length === 1 &&
      singleRows[0].status === 'Present' &&
      singleView.text.includes('Attendance was saved for 1 employee.')
  );

  const duplicatePage = await request('GET', '/admin/attendance/mark?date=2026-12-03', { jar });
  const duplicate = await request('POST', '/admin/attendance/mark', {
    jar,
    body: {
      _csrf: csrfFrom(duplicatePage.text),
      attendance_date: '2026-12-03',
      ...markFields(rahul.id, { status: 'Present', check_in: '09:10', check_out: '18:00' })
    }
  });
  const duplicateRows = await remember(rahul.id, '2026-12-03');
  check(
    'duplicate attendance for the same employee and date is rejected',
    duplicate.status === 409 &&
      duplicate.text.includes('already has attendance') &&
      duplicate.text.includes('Nothing was saved') &&
      duplicateRows.length === 1
  );

  const bulkPage = await request('GET', '/admin/attendance/mark?date=2026-12-04', { jar });
  const bulk = await request('POST', '/admin/attendance/mark', {
    jar,
    body: {
      _csrf: csrfFrom(bulkPage.text),
      attendance_date: '2026-12-04',
      ...markFields(rahul.id, { status: 'Present', check_in: '09:00', check_out: '17:30', remarks: 'Bulk present' }),
      ...markFields(ananya.id, { status: 'Half Day', check_in: '09:40', check_out: '13:00', remarks: 'Bulk half day' })
    }
  });
  const bulkRahul = await remember(rahul.id, '2026-12-04');
  const bulkAnanya = await remember(ananya.id, '2026-12-04');
  check(
    'mark attendance for multiple employees',
    bulk.status === 302 &&
      bulkRahul.length === 1 &&
      bulkRahul[0].status === 'Present' &&
      bulkAnanya.length === 1 &&
      bulkAnanya[0].status === 'Half Day' &&
      bulkAnanya[0].remarks === 'Bulk half day'
  );

  const badPage = await request('GET', '/admin/attendance/mark?date=2026-12-05', { jar });
  const badBatch = await request('POST', '/admin/attendance/mark', {
    jar,
    body: {
      _csrf: csrfFrom(badPage.text),
      attendance_date: '2026-12-05',
      ...markFields(rahul.id, { status: 'Present', check_in: '10:00', check_out: '09:00' }),
      ...markFields(ananya.id, { status: 'Present', check_in: '09:00', check_out: '18:00' })
    }
  });
  const badRahul = await remember(rahul.id, '2026-12-05');
  const badAnanya = await remember(ananya.id, '2026-12-05');
  check(
    'a bad check-out rolls back the whole batch',
    badBatch.status === 422 &&
      badBatch.text.includes('Check-out cannot be earlier than check-in') &&
      badRahul.length === 0 &&
      badAnanya.length === 0
  );

  const missingCheckIn = await request('POST', '/admin/attendance/mark', {
    jar,
    body: {
      _csrf: csrfFrom(badPage.text),
      attendance_date: '2026-12-05',
      ...markFields(rahul.id, { status: 'Present', check_in: '', check_out: '' })
    }
  });
  check(
    'present attendance requires check-in',
    missingCheckIn.status === 422 && missingCheckIn.text.includes('Check-in is required')
  );

  const future = await request('POST', '/admin/attendance/mark', {
    jar,
    body: {
      _csrf: csrfFrom(badPage.text),
      attendance_date: plusDays(isoToday(), 2),
      ...markFields(rahul.id, { status: 'Absent' })
    }
  });
  check('future attendance dates are rejected', future.status === 422 && future.text.includes('future date'));

  const editPage = await request('GET', `/admin/attendance/${singleRows[0].id}/edit`, { jar });
  const badUpdate = await request('POST', `/admin/attendance/${singleRows[0].id}/update`, {
    jar,
    body: {
      _csrf: csrfFrom(editPage.text),
      status: 'Present',
      check_in: '11:00',
      check_out: '10:00',
      remarks: 'Too early'
    }
  });
  const goodUpdate = await request('POST', `/admin/attendance/${singleRows[0].id}/update`, {
    jar,
    body: {
      _csrf: csrfFrom(editPage.text),
      status: 'Present',
      check_in: '09:15',
      check_out: '18:10',
      remarks: 'Updated register'
    }
  });
  const updated = await request('GET', `/admin/attendance/${singleRows[0].id}`, { jar });
  check(
    'attendance can be updated and an earlier check-out is rejected',
    badUpdate.status === 422 &&
      badUpdate.text.includes('Check-out cannot be earlier than check-in') &&
      goodUpdate.status === 302 &&
      updated.text.includes('Updated register') &&
      updated.text.includes('09:15') &&
      updated.text.includes('18:10')
  );

  const search = await request('GET', `/admin/attendance/records?search=${rahul.employee_code}&date=2026-12-03`, { jar });
  check(
    'search by employee code keeps the filter',
    search.status === 200 &&
      search.text.includes(rahul.employee_code) &&
      search.text.includes('Updated register') &&
      search.text.includes(`value="${rahul.employee_code}"`) &&
      !search.text.includes('Ananya')
  );

  const ranged = await request(
    'GET',
    '/admin/attendance/records?from=2026-12-03&to=2026-12-04&status=Half%20Day',
    { jar }
  );
  check(
    'date range and status filters',
    ranged.status === 200 &&
      ranged.text.includes('Ananya') &&
      ranged.text.includes('Half Day') &&
      ranged.text.includes('value="2026-12-03"') &&
      !ranged.text.includes('Updated register')
  );

  const byDepartment = await request(
    'GET',
    `/admin/attendance/records?date=2026-12-01&department_id=${engineering.department_id}`,
    { jar }
  );
  check(
    'department filter',
    byDepartment.status === 200 &&
      byDepartment.text.includes('Arjun') &&
      byDepartment.text.includes('Ananya') &&
      !byDepartment.text.includes('Priya')
  );

  const paged = await request('GET', '/admin/attendance/records?date=2026-12-01&limit=1&page=1', { jar });
  check(
    'pagination keeps the date filter',
    paged.status === 200 && paged.text.includes('Page 1 of') && paged.text.includes('date=2026-12-01') && paged.text.includes('page=2')
  );

  const history = await request('GET', `/admin/employees/${ananya.id}/attendance?year=2026&month=12`, { jar });
  check(
    'employee attendance history calculates the month',
    history.status === 200 &&
      history.text.includes(ananya.first_name) &&
      history.text.includes('2026-12-01') &&
      history.text.includes('2026-12-04') &&
      history.text.includes('Half Day') &&
      stat(history.text, 'half') === '1' &&
      stat(history.text, 'percentage') === '75%'
  );

  const priyaHistory = await request('GET', `/admin/employees/${priya.id}/attendance?year=2026&month=12`, { jar });
  check(
    'existing employee history is unchanged',
    priyaHistory.status === 200 && priyaHistory.text.includes('2026-12-01') && priyaHistory.text.includes('2026-12-02')
  );

  const monthly = await request(
    'GET',
    `/admin/attendance/reports?type=department&department_id=${engineering.department_id}&month=2026-12`,
    { jar }
  );
  check(
    'department report uses attendance rows',
    monthly.status === 200 &&
      monthly.text.includes('Department attendance') &&
      monthly.text.includes('Ananya') &&
      monthly.text.includes('Arjun') &&
      !monthly.text.includes('>Priya<') &&
      monthly.text.includes('Export CSV')
  );

  const exported = await request(
    'GET',
    '/admin/attendance/reports/export?type=daily&date=2026-12-01',
    { jar }
  );
  check(
    'csv export contains only the selected day',
    exported.status === 200 &&
      (exported.headers.get('content-type') || '').includes('text/csv') &&
      (exported.headers.get('content-disposition') || '').includes('attendance-daily-2026-12-01.csv') &&
      exported.text.includes('Priya') &&
      exported.text.includes('Employee code') &&
      !exported.text.includes('Updated register') &&
      !exported.text.includes('Bulk half day')
  );

  const calendar = await request(
    'GET',
    `/admin/attendance/calendar?month=2026-12&employee_id=${priya.id}`,
    { jar }
  );
  check(
    'calendar shows a present day from MySQL',
    calendar.status === 200 &&
      calendar.text.includes('December 2026') &&
      calendar.text.includes('day-present') &&
      calendar.text.includes('>Present<') &&
      calendar.text.includes(`value="${priya.id}" selected`)
  );

  const allMonth = await request('GET', '/admin/attendance/calendar?month=2026-12', { jar });
  check('calendar can show every employee', allMonth.status === 200 && allMonth.text.includes('present</span>'));

  const employeesPage = await request('GET', '/admin/employees', { jar });
  const departmentsPage = await request('GET', '/admin/departments', { jar });
  const dashboard = await request('GET', '/admin/dashboard', { jar });
  const apiAttendance = await request('GET', '/api/attendance?limit=1');
  check('employee module still renders', employeesPage.status === 200 && employeesPage.text.includes('Employee management'));
  check('department module still renders', departmentsPage.status === 200 && departmentsPage.text.includes('Department management'));
  check('dashboard still renders', dashboard.status === 200 && dashboard.text.includes('Dashboard'));
  check('attendance api still responds', apiAttendance.status === 200 && apiAttendance.json.success === true);

  const arjunHistory = await request('GET', `/admin/employees/${arjun.id}/attendance?year=2026&month=12`, { jar });
  check('late arrival is counted for Arjun', arjunHistory.status === 200 && stat(arjunHistory.text, 'late') === '1');

  if (failures.length) {
    throw new Error(`${failures.length} check(s) failed`);
  }

  console.log('Attendance admin checks passed.');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(cleanup);
