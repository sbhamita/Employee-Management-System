const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';

const failures = [];
const jar = {};

function updateJar(response) {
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

function cookieHeader() {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function check(name, condition, detail) {
  if (condition) {
    console.log(`PASS ${name}`);
    return;
  }

  failures.push(name);
  console.error(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
}

async function request(method, path, body) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  };

  if (Object.keys(jar).length) {
    headers.Cookie = cookieHeader();
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  updateJar(response);
  const text = await response.text();
  let json = null;

  if (text) {
    try {
      json = JSON.parse(text);
    } catch (error) {
      json = { raw: text };
    }
  }

  return { status: response.status, json };
}

async function waitForApi() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      const response = await request('GET', '/health');
      if (response.status === 200 && response.json && response.json.success) {
        return;
      }
    } catch (error) {
      // The server may still be restarting.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error('API did not become ready. Start it with npm run dev, then run npm run api:test.');
}

function employeePayload(stamp, departmentId, designationId, email) {
  return {
    first_name: 'Phase',
    last_name: `Tester${stamp}`,
    email,
    phone: '9000000001',
    gender: 'Other',
    date_of_birth: '1995-05-05',
    address: '1 Test Lane',
    department_id: departmentId,
    designation_id: designationId,
    joining_date: '2026-01-15',
    salary: 45000,
    employment_status: 'Active'
  };
}

async function main() {
  await waitForApi();

  const stamp = Date.now();
  const created = {};

  try {
    const health = await request('GET', '/health');
    check('health', health.status === 200 && health.json.success === true, health.status);

    const home = await fetch(`${baseUrl}/`);
    check('home page', home.status === 200);

    const anonymous = await fetch(`${baseUrl}/api/employees?limit=1`, { headers: { Accept: 'application/json' } });
    check('compatibility api requires a session', anonymous.status === 401);

    const login = await request('POST', '/api/v1/auth/login', {
      email: 'admin@ems.local',
      password: 'Admin@12345'
    });
    check('api login for compatibility checks', login.status === 200 && login.json.success === true);

    const invalidEmployee = await request('POST', '/api/employees', { first_name: 'A' });
    check('employee validation', invalidEmployee.status === 422 && invalidEmployee.json.success === false);

    const missingEmployee = await request('GET', '/api/employees/999999');
    check('missing employee', missingEmployee.status === 404, JSON.stringify(missingEmployee.json));

    const employees = await request('GET', '/api/employees?page=1&limit=2&sort=name&order=asc');
    check(
      'employee list',
      employees.status === 200 &&
        Array.isArray(employees.json.data) &&
        employees.json.data.length <= 2 &&
        employees.json.meta.page === 1 &&
        employees.json.data.every((row) => row.department_name && row.designation_name)
    );

    const search = await request('GET', '/api/employees?search=Priya');
    check(
      'employee search',
      search.status === 200 && search.json.data.some((row) => row.email === 'priya.sharma@ems.local')
    );

    const filtered = await request('GET', '/api/employees?department_id=2&status=Active');
    check(
      'employee filter',
      filtered.status === 200 &&
        filtered.json.data.every((row) => row.department_id === 2 && row.employment_status === 'Active')
    );

    const departments = await request('GET', '/api/departments');
    check(
      'department list',
      departments.status === 200 &&
        departments.json.data.some((row) => row.department_name === 'Engineering' && row.employee_count >= 1)
    );

    const department = await request('POST', '/api/departments', {
      department_name: `Quality ${stamp}`,
      description: 'Temporary phase 3 department',
      status: 'Active'
    });
    check('create department', department.status === 201 && department.json.data.id, department.status);
    created.departmentId = department.json && department.json.data && department.json.data.id;

    const duplicateDepartment = await request('POST', '/api/departments', {
      department_name: `Quality ${stamp}`
    });
    check('duplicate department', duplicateDepartment.status === 409);

    const updatedDepartment = await request('PUT', `/api/departments/${created.departmentId}`, {
      description: 'Updated description'
    });
    check(
      'update department',
      updatedDepartment.status === 200 && updatedDepartment.json.data.description === 'Updated description'
    );

    const designation = await request('POST', '/api/designations', {
      department_id: created.departmentId,
      designation_name: `Analyst ${stamp}`,
      description: 'Temporary designation'
    });
    check('create designation', designation.status === 201 && designation.json.data.department_id === created.departmentId);
    created.designationId = designation.json.data.id;

    const duplicateDesignation = await request('POST', '/api/designations', {
      department_id: created.departmentId,
      designation_name: `Analyst ${stamp}`
    });
    check('duplicate designation', duplicateDesignation.status === 409);

    const byDepartment = await request('GET', `/api/designations?department_id=${created.departmentId}`);
    check(
      'designations by department',
      byDepartment.status === 200 && byDepartment.json.data.some((row) => row.id === created.designationId)
    );

    const blockedDepartmentDelete = await request('DELETE', `/api/departments/${created.departmentId}`);
    check('blocked department delete', blockedDepartmentDelete.status === 409);

    const wrongDesignation = await request('POST', '/api/employees', {
      ...employeePayload(stamp, 1, created.designationId, `wrong.${stamp}@ems.local`)
    });
    check('designation department mismatch', wrongDesignation.status === 422, JSON.stringify(wrongDesignation.json));

    const email = `phase.${stamp}@ems.local`;
    const employee = await request(
      'POST',
      '/api/employees',
      employeePayload(stamp, created.departmentId, created.designationId, email)
    );
    check(
      'create employee',
      employee.status === 201 && /^EMP\d{3,}$/.test(employee.json.data.employee_code),
      JSON.stringify(employee.json)
    );
    created.employeeId = employee.json.data.id;

    const duplicateEmail = await request(
      'POST',
      '/api/employees',
      employeePayload(`${stamp}b`, created.departmentId, created.designationId, email)
    );
    check('duplicate email', duplicateEmail.status === 409);

    const fetched = await request('GET', `/api/employees/${created.employeeId}`);
    check('get employee', fetched.status === 200 && fetched.json.data.email === email);

    const updatedEmployee = await request('PUT', `/api/employees/${created.employeeId}`, {
      salary: 48000
    });
    check('update employee', updatedEmployee.status === 200 && Number(updatedEmployee.json.data.salary) === 48000);

    const foundByCode = await request('GET', `/api/employees?search=${employee.json.data.employee_code}`);
    check('search by employee code', foundByCode.status === 200 && foundByCode.json.data.some((row) => row.id === created.employeeId));

    const attendance = await request('POST', '/api/attendance', {
      employee_id: created.employeeId,
      attendance_date: '2026-12-20',
      status: 'Present',
      check_in: '09:15',
      check_out: '18:00'
    });
    check('create attendance', attendance.status === 201 && attendance.json.data.check_in === '09:15:00');
    created.attendanceId = attendance.json.data.id;

    const duplicateAttendance = await request('POST', '/api/attendance', {
      employee_id: created.employeeId,
      attendance_date: '2026-12-20',
      status: 'Absent'
    });
    check('duplicate attendance', duplicateAttendance.status === 409);

    const attendanceList = await request(
      'GET',
      `/api/attendance?employee_id=${created.employeeId}&attendance_date=2026-12-20&status=Present`
    );
    check('filter attendance', attendanceList.status === 200 && attendanceList.json.data.length === 1);

    const updatedAttendance = await request('PUT', `/api/attendance/${created.attendanceId}`, {
      check_out: '18:10:00'
    });
    check('update attendance', updatedAttendance.status === 200 && updatedAttendance.json.data.check_out === '18:10:00');

    const badLeave = await request('POST', '/api/leaves', {
      employee_id: created.employeeId,
      leave_type: 'Annual',
      start_date: '2026-12-22',
      end_date: '2026-12-21',
      reason: 'Dates are reversed'
    });
    check('invalid leave dates', badLeave.status === 422);

    const leave = await request('POST', '/api/leaves', {
      employee_id: created.employeeId,
      leave_type: 'Annual',
      start_date: '2026-12-21',
      end_date: '2026-12-22',
      reason: 'Phase 3 API test'
    });
    check('create leave', leave.status === 201 && leave.json.data.status === 'Pending');
    created.leaveId = leave.json.data.id;

    const approved = await request('PATCH', `/api/leaves/${created.leaveId}/status`, {
      status: 'Approved'
    });
    check('approve leave', approved.status === 200 && approved.json.data.status === 'Approved');

    const leaveList = await request(
      'GET',
      `/api/leaves?employee_id=${created.employeeId}&status=Approved&leave_type=Annual`
    );
    check('filter leave', leaveList.status === 200 && leaveList.json.data.length === 1);

    const blockedEmployeeDelete = await request('DELETE', `/api/employees/${created.employeeId}`);
    check('blocked employee delete', blockedEmployeeDelete.status === 409);

    const blockedDesignationDelete = await request('DELETE', `/api/designations/${created.designationId}`);
    check('blocked designation delete', blockedDesignationDelete.status === 409);

    const unknownRoute = await request('GET', '/api/does-not-exist');
    check('unknown api route', unknownRoute.status === 404 && unknownRoute.json.success === false);
  } finally {
    if (created.leaveId) {
      const deletedLeave = await request('DELETE', `/api/leaves/${created.leaveId}`);
      check('delete leave', deletedLeave.status === 200);
    }

    if (created.attendanceId) {
      const deletedAttendance = await request('DELETE', `/api/attendance/${created.attendanceId}`);
      check('delete attendance', deletedAttendance.status === 200);
    }

    if (created.employeeId) {
      const deletedEmployee = await request('DELETE', `/api/employees/${created.employeeId}`);
      check('delete employee', deletedEmployee.status === 200);
    }

    if (created.designationId) {
      const deletedDesignation = await request('DELETE', `/api/designations/${created.designationId}`);
      check('delete designation', deletedDesignation.status === 200);
    }

    if (created.departmentId) {
      const deletedDepartment = await request('DELETE', `/api/departments/${created.departmentId}`);
      check('delete department', deletedDepartment.status === 200);
    }
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} check(s) failed.`);
    process.exit(1);
  }

  console.log('\nAll API checks passed.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
