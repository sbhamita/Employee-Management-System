require('dotenv').config();

const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const failures = [];
let sessionJar = null;
const createdLeaves = new Set();
const createdAttendance = new Set();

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
    body: {
      email: 'admin@ems.local',
      password: 'Admin@12345',
      _csrf: csrfFrom(page.text)
    }
  });
}

async function rememberLeave(employeeId, startDate) {
  const listed = await request('GET', `/api/leaves?employee_id=${employeeId}&limit=100`);
  const rows = (listed.json && listed.json.data) || [];
  rows
    .filter((row) => row.start_date === startDate)
    .forEach((row) => createdLeaves.add(row.id));
  return rows.filter((row) => row.start_date === startDate);
}

async function rememberAttendance(employeeId, date) {
  const listed = await request('GET', `/api/attendance?employee_id=${employeeId}&attendance_date=${date}&limit=20`);
  const rows = (listed.json && listed.json.data) || [];
  rows.forEach((row) => createdAttendance.add(row.id));
  return rows;
}

async function cleanup() {
  for (const id of createdLeaves) {
    await request('DELETE', `/api/leaves/${id}`);
  }

  for (const id of createdAttendance) {
    await request('DELETE', `/api/attendance/${id}`);
  }
}

async function main() {
  await waitForLogin();
  const guest = await request('GET', '/admin/leaves');
  const guestExport = await request('GET', '/admin/leaves/reports/export?type=monthly&month=2026-12');
  check('guest leave dashboard redirects to login', guest.status === 302 && guest.headers.get('location') === '/admin/login');
  check('guest leave export redirects to login', guestExport.status === 302 && guestExport.headers.get('location') === '/admin/login');

  const jar = {};
  const signedIn = await login(jar);
  sessionJar = jar;
  check('admin can sign in', signedIn.status === 302);

  const apiLeaves = await request('GET', '/api/leaves?limit=100');
  const rows = apiLeaves.json.data;
  const board = await request('GET', '/admin/leaves', { jar });
  check(
    'leave dashboard counts come from leave rows',
    board.status === 200 &&
      stat(board.text, 'total') === String(rows.length) &&
      stat(board.text, 'pending') === String(rows.filter((row) => row.status === 'Pending').length) &&
      stat(board.text, 'approved') === String(rows.filter((row) => row.status === 'Approved').length) &&
      stat(board.text, 'rejected') === String(rows.filter((row) => row.status === 'Rejected').length) &&
      board.text.includes('Recent leave requests')
  );

  const employees = await request('GET', '/api/employees?limit=100');
  const people = employees.json.data;
  const rahul = people.find((row) => row.first_name === 'Rahul');
  const ananya = people.find((row) => row.first_name === 'Ananya');
  const priya = people.find((row) => row.first_name === 'Priya');
  const neha = people.find((row) => row.first_name === 'Neha');

  const form = await request('GET', '/admin/leaves/create', { jar });
  const missing = await request('POST', '/admin/leaves', {
    jar,
    body: { _csrf: csrfFrom(form.text), employee_id: rahul.id, leave_type: 'Casual Leave' }
  });
  check('required leave fields are rejected', missing.status === 422 && missing.text.includes('Start date'));

  const reversed = await request('POST', '/admin/leaves', {
    jar,
    body: {
      _csrf: csrfFrom(form.text),
      employee_id: rahul.id,
      leave_type: 'Casual Leave',
      start_date: '2027-01-12',
      end_date: '2027-01-11',
      reason: 'Dates are reversed'
    }
  });
  check('end date before start date is rejected', reversed.status === 422 && reversed.text.includes('End date cannot be before'));

  const created = await request('POST', '/admin/leaves', {
    jar,
    body: {
      _csrf: csrfFrom(form.text),
      employee_id: rahul.id,
      leave_type: 'Casual Leave',
      start_date: '2027-01-11',
      end_date: '2027-01-12',
      reason: 'Phase 9 casual leave',
      total_days: '99'
    }
  });
  const casualRows = await rememberLeave(rahul.id, '2027-01-11');
  check(
    'leave duration is calculated on the server',
    created.status === 302 && casualRows.length === 1 && Number(casualRows[0].total_days) === 2 && casualRows[0].status === 'Pending'
  );

  const overlapForm = await request('GET', '/admin/leaves/create', { jar });
  const overlap = await request('POST', '/admin/leaves', {
    jar,
    body: {
      _csrf: csrfFrom(overlapForm.text),
      employee_id: rahul.id,
      leave_type: 'Sick Leave',
      start_date: '2027-01-12',
      end_date: '2027-01-13',
      reason: 'Overlaps the casual request'
    }
  });
  const overlapRows = await rememberLeave(rahul.id, '2027-01-12');
  check('overlapping leave is rejected', overlap.status === 409 && overlapRows.length === 0);

  const details = await request('GET', `/admin/leaves/${casualRows[0].id}`, { jar });
  check(
    'leave details show the request',
    details.status === 200 && details.text.includes('Phase 9 casual leave') && details.text.includes('Rahul')
  );

  const balancesBefore = await request('GET', `/admin/leaves/balances?year=2027&employee_id=${rahul.id}&leave_type=Casual%20Leave`, { jar });
  const usedBefore = (balancesBefore.text.match(/data-balance="used">([^<]+)/) || [])[1];
  check('pending leave does not reduce the balance', balancesBefore.status === 200 && usedBefore === '0');

  const approvePage = await request('GET', `/admin/leaves/${casualRows[0].id}`, { jar });
  const approved = await request('POST', `/admin/leaves/${casualRows[0].id}/approve`, {
    jar,
    body: { _csrf: csrfFrom(approvePage.text), admin_remarks: 'Approved for the test' }
  });
  const approvedRow = await request('GET', `/api/leaves/${casualRows[0].id}`);
  await rememberAttendance(rahul.id, '2027-01-11');
  await rememberAttendance(rahul.id, '2027-01-12');
  check('pending leave can be approved', approved.status === 302 && approvedRow.json.data.status === 'Approved');

  const again = await request('POST', `/admin/leaves/${casualRows[0].id}/approve`, {
    jar,
    body: { _csrf: csrfFrom(approvePage.text), admin_remarks: 'Again' }
  });
  check('a second approval is rejected', again.status === 409);

  const balancesAfter = await request('GET', `/admin/leaves/balances?year=2027&employee_id=${rahul.id}&leave_type=Casual%20Leave`, { jar });
  const usedAfter = (balancesAfter.text.match(/data-balance="used">([^<]+)/) || [])[1];
  check('approved leave reduces the casual balance', usedAfter === '2');

  const rejectForm = await request('GET', '/admin/leaves/create', { jar });
  const sickCreate = await request('POST', '/admin/leaves', {
    jar,
    body: {
      _csrf: csrfFrom(rejectForm.text),
      employee_id: priya.id,
      leave_type: 'Sick Leave',
      start_date: '2027-01-18',
      end_date: '2027-01-18',
      reason: 'Phase 9 sick leave'
    }
  });
  const sickRows = await rememberLeave(priya.id, '2027-01-18');
  const sickPage = await request('GET', `/admin/leaves/${sickRows[0].id}`, { jar });
  const missingReason = await request('POST', `/admin/leaves/${sickRows[0].id}/reject`, {
    jar,
    body: { _csrf: csrfFrom(sickPage.text), admin_remarks: '' }
  });
  const rejected = await request('POST', `/admin/leaves/${sickRows[0].id}/reject`, {
    jar,
    body: { _csrf: csrfFrom(sickPage.text), admin_remarks: 'Not enough notice' }
  });
  const rejectedAgain = await request('POST', `/admin/leaves/${sickRows[0].id}/reject`, {
    jar,
    body: { _csrf: csrfFrom(sickPage.text), admin_remarks: 'Again' }
  });
  const priyaBalance = await request('GET', `/admin/leaves/balances?year=2027&employee_id=${priya.id}&leave_type=Sick%20Leave`, { jar });
  const priyaUsed = (priyaBalance.text.match(/data-balance="used">([^<]+)/) || [])[1];
  check('rejection requires a reason', sickCreate.status === 302 && missingReason.status === 422);
  check('pending leave can be rejected', rejected.status === 302);
  check('a second rejection is rejected', rejectedAgain.status === 409);
  check('rejected leave does not reduce the balance', priyaUsed === '0');

  const unpaidForm = await request('GET', '/admin/leaves/create', { jar });
  await request('POST', '/admin/leaves', {
    jar,
    body: {
      _csrf: csrfFrom(unpaidForm.text),
      employee_id: ananya.id,
      leave_type: 'Unpaid Leave',
      start_date: '2027-01-20',
      end_date: '2027-01-21',
      reason: 'Phase 9 unpaid leave'
    }
  });
  const unpaidRows = await rememberLeave(ananya.id, '2027-01-20');
  const unpaidPage = await request('GET', `/admin/leaves/${unpaidRows[0].id}`, { jar });
  await request('POST', `/admin/leaves/${unpaidRows[0].id}/approve`, {
    jar,
    body: { _csrf: csrfFrom(unpaidPage.text), admin_remarks: 'Unpaid approved' }
  });
  await rememberAttendance(ananya.id, '2027-01-20');
  await rememberAttendance(ananya.id, '2027-01-21');
  const ananyaCasual = await request('GET', `/admin/leaves/balances?year=2027&employee_id=${ananya.id}&leave_type=Casual%20Leave`, { jar });
  const ananyaUsed = (ananyaCasual.text.match(/data-balance="used">([^<]+)/) || [])[1];
  const unpaidBoard = await request('GET', `/admin/leaves/balances?year=2027&employee_id=${ananya.id}&leave_type=Unpaid%20Leave`, { jar });
  check('unpaid leave does not reduce casual balance', ananyaUsed === '0');
  check('unpaid leave is listed separately', unpaidBoard.text.includes(`data-unpaid="${ananya.id}"`) && unpaidBoard.text.includes('>2<'));

  const tooLongForm = await request('GET', '/admin/leaves/create', { jar });
  await request('POST', '/admin/leaves', {
    jar,
    body: {
      _csrf: csrfFrom(tooLongForm.text),
      employee_id: rahul.id,
      leave_type: 'Casual Leave',
      start_date: '2027-02-01',
      end_date: '2027-02-13',
      reason: 'Longer than the remaining balance'
    }
  });
  const longRows = await rememberLeave(rahul.id, '2027-02-01');
  const longPage = await request('GET', `/admin/leaves/${longRows[0].id}`, { jar });
  const blocked = await request('POST', `/admin/leaves/${longRows[0].id}/approve`, {
    jar,
    body: { _csrf: csrfFrom(longPage.text), admin_remarks: 'Too long' }
  });
  const longAfter = await request('GET', `/api/leaves/${longRows[0].id}`);
  check('approval cannot make a balance negative', blocked.status === 422 && longAfter.json.data.status === 'Pending');

  const history = await request('GET', `/admin/employees/${neha.id}/leaves?year=2026&month=12`, { jar });
  check(
    'employee leave history shows the seeded sick leave',
    history.status === 200 && history.text.includes('Sick') && stat(history.text, 'approved') === '1'
  );

  const search = await request('GET', `/admin/leaves/requests?search=${rahul.employee_code}&status=Approved`, { jar });
  check(
    'request search keeps the employee filter',
    search.status === 200 && search.text.includes('Rahul') && search.text.includes(`value="${rahul.employee_code}"`)
  );

  const ranged = await request('GET', '/admin/leaves/requests?from=2026-12-01&to=2026-12-31&status=Pending', { jar });
  check('date range and status filters', ranged.status === 200 && ranged.text.includes('Arjun') && ranged.text.includes('value="2026-12-01"'));

  const pageTwo = await request('GET', '/admin/leaves/requests?limit=1&status=Approved&page=2', { jar });
  check(
    'pagination keeps the status filter',
    pageTwo.status === 200 &&
      pageTwo.text.includes('value="Approved" selected') &&
      pageTwo.text.includes('Page 2 of') &&
      pageTwo.text.includes('status=Approved')
  );

  const calendar = await request('GET', '/admin/leaves/calendar?month=2026-12', { jar });
  const nextMonth = await request('GET', '/admin/leaves/calendar?month=2027-01', { jar });
  check(
    'calendar shows approved leave and can change month',
    calendar.status === 200 &&
      calendar.text.includes('December 2026') &&
      calendar.text.includes('Neha') &&
      !calendar.text.includes('Family travel') &&
      nextMonth.status === 200 &&
      nextMonth.text.includes('January 2027') &&
      nextMonth.text.includes('Rahul')
  );

  const report = await request('GET', '/admin/leaves/reports?type=department&month=2026-12', { jar });
  check('department report uses leave rows', report.status === 200 && report.text.includes('Finance') && report.text.includes('Department leave'));

  const csv = await request('GET', '/admin/leaves/reports/export?type=monthly&month=2026-12', { jar });
  check(
    'csv export contains the selected month',
    csv.status === 200 &&
      (csv.headers.get('content-type') || '').includes('text/csv') &&
      (csv.headers.get('content-disposition') || '').includes('leave-monthly-2026-12.csv') &&
      csv.text.includes('Neha') &&
      csv.text.includes('Request ID') &&
      !csv.text.includes('Phase 9 casual leave')
  );

  const profile = await request('GET', `/admin/employees/${neha.id}`, { jar });
  const attendance = await request('GET', '/admin/attendance', { jar });
  const dashboard = await request('GET', '/admin/dashboard', { jar });
  check('employee profile links to leave history', profile.status === 200 && profile.text.includes(`/admin/employees/${neha.id}/leaves`));
  check('attendance module still renders', attendance.status === 200 && attendance.text.includes('Attendance'));
  check('dashboard still renders', dashboard.status === 200 && dashboard.text.includes('Pending leave'));

  if (failures.length) {
    throw new Error(`${failures.length} check(s) failed`);
  }

  console.log('Leave admin checks passed.');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(cleanup);
