require('dotenv').config();

const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const failures = [];
let sessionJar = null;
const stamp = Date.now();
const deptA = `Phase7 Alpha ${stamp}`;
const deptB = `Phase7 Beta ${stamp}`;
const sharedName = `Phase7 Shared ${stamp}`;
const moverName = `Phase7 Mover ${stamp}`;
const created = {
  departments: [],
  designations: []
};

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

async function request(method, urlPath, { jar, body, json, headers = {}, redirect = 'manual' } = {}) {
  const requestHeaders = { ...headers };
  const cookies = jar || sessionJar;

  if (cookies && Object.keys(cookies).length) {
    requestHeaders.Cookie = cookieHeader(cookies);
  }

  let payload;

  if (json) {
    requestHeaders['Content-Type'] = 'application/json';
    requestHeaders.Accept = 'application/json';
    payload = JSON.stringify(json);
  } else if (body) {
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

  if ((response.headers.get('content-type') || '').includes('application/json')) {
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

function idFromLocation(location) {
  const match = String(location || '').match(/\/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

async function waitForLogin() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      const response = await request('GET', '/admin/login');
      if (response.status === 200 && response.text.includes('Admin sign in')) {
        return;
      }
    } catch (error) {
      // The server may still be starting.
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

async function cleanup() {
  for (const id of created.designations) {
    try {
      await request('DELETE', `/api/designations/${id}`);
    } catch (error) {
      console.error(`Cleanup could not delete designation ${id}`);
    }
  }

  for (const id of created.departments) {
    try {
      await request('DELETE', `/api/departments/${id}`);
    } catch (error) {
      console.error(`Cleanup could not delete department ${id}`);
    }
  }
}

async function main() {
  await waitForLogin();

  const guestDepartment = await request('GET', '/admin/departments');
  const guestDesignation = await request('GET', '/admin/designations');
  check(
    'guest department list redirects to login',
    guestDepartment.status === 302 && guestDepartment.headers.get('location') === '/admin/login'
  );
  check(
    'guest designation list redirects to login',
    guestDesignation.status === 302 && guestDesignation.headers.get('location') === '/admin/login'
  );

  const jar = {};
  const signedIn = await login(jar);
  sessionJar = jar;
  check('admin can sign in', signedIn.status === 302);

  const apiDepartments = await request('GET', '/api/departments');
  const apiDesignations = await request('GET', '/api/designations');
  check(
    'department api still returns every row',
    apiDepartments.status === 200 &&
      apiDepartments.json.success === true &&
      Array.isArray(apiDepartments.json.data) &&
      apiDepartments.json.meta.total === apiDepartments.json.data.length &&
      apiDepartments.json.meta.totalPages === undefined
  );
  check(
    'designation api still returns rows',
    apiDesignations.status === 200 && Array.isArray(apiDesignations.json.data) && apiDesignations.json.data.length > 0
  );

  const engineering = apiDepartments.json.data.find((row) => row.department_name === 'Engineering');
  const finance = apiDepartments.json.data.find((row) => row.department_name === 'Finance');
  const softwareEngineer = apiDesignations.json.data.find((row) => row.designation_name === 'Software Engineer');
  const engineerEmployees = await request('GET', `/api/employees?department_id=${engineering.id}&limit=10`);
  const engineerEmployee = engineerEmployees.json.data[0];

  const list = await request('GET', '/admin/departments', { jar });
  check(
    'department list renders',
    list.status === 200 &&
      list.text.includes('Department management') &&
      list.text.includes('Add department') &&
      list.text.includes('Engineering') &&
      list.text.includes('href="/admin/departments"')
  );

  const search = await request('GET', '/admin/departments?search=Engineering&status=', { jar });
  check(
    'department search finds Engineering',
    search.status === 200 &&
      search.text.includes('value="Engineering"') &&
      search.text.includes('1 department') &&
      search.text.includes('Engineering') &&
      !search.text.includes('Status must be')
  );

  const missing = await request('GET', '/admin/departments?search=zzznomatch', { jar });
  check('department search empty state', missing.status === 200 && missing.text.includes('No departments match these filters.'));

  const paged = await request('GET', '/admin/departments?limit=1&page=1&search=e', { jar });
  check(
    'department pagination keeps the search',
    paged.status === 200 && paged.text.includes('Page 1 of') && paged.text.includes('search=e') && paged.text.includes('page=2')
  );

  const sorted = await request('GET', '/admin/departments?sort=employee_count&order=desc', { jar });
  check('department sort is marked', sorted.status === 200 && sorted.text.includes('is-sorted-desc'));

  const badSort = await request('GET', '/admin/departments?sort=salary', { jar });
  check(
    'invalid department sort is rejected without hiding the list',
    badSort.status === 200 && badSort.text.includes('Sort must be one of') && badSort.text.includes('Engineering')
  );

  const createPage = await request('GET', '/admin/departments/create', { jar });
  const createdDepartment = await request('POST', '/admin/departments', {
    jar,
    body: {
      _csrf: csrfFrom(createPage.text),
      department_name: deptA,
      description: 'Phase 7 department',
      status: 'Active'
    }
  });
  const deptAId = idFromLocation(createdDepartment.headers.get('location'));
  if (deptAId) created.departments.push(deptAId);
  check('create department', createdDepartment.status === 302 && deptAId > 0, String(createdDepartment.status));

  const createdView = await request('GET', `/admin/departments/${deptAId}`, { jar });
  check(
    'view new department',
    createdView.status === 200 &&
      createdView.text.includes(`${deptA} was added.`) &&
      createdView.text.includes('No designations belong to this department yet.') &&
      createdView.text.includes('No employees are assigned to this department.')
  );

  const duplicate = await request('POST', '/admin/departments', {
    jar,
    body: {
      _csrf: csrfFrom(createdView.text),
      department_name: deptA,
      description: 'Duplicate',
      status: 'Active'
    }
  });
  check(
    'duplicate department stays on the form',
    duplicate.status === 422 && duplicate.text.includes('A department with this name already exists')
  );

  const blankName = await request('POST', '/admin/departments', {
    jar,
    body: { _csrf: csrfFrom(createdView.text), department_name: '   ', description: '', status: 'Active' }
  });
  check('blank department name is rejected', blankName.status === 422 && blankName.text.includes('Department name is required'));

  const editPage = await request('GET', `/admin/departments/${deptAId}/edit`, { jar });
  const updated = await request('POST', `/admin/departments/${deptAId}/update`, {
    jar,
    body: {
      _csrf: csrfFrom(editPage.text),
      department_name: deptA,
      description: 'Updated phase 7 description',
      status: 'Active'
    }
  });
  const updatedView = await request('GET', updated.headers.get('location'), { jar });
  check(
    'edit department',
    updated.status === 302 &&
      updatedView.status === 200 &&
      updatedView.text.includes('Department details were saved.') &&
      updatedView.text.includes('Updated phase 7 description')
  );

  const inactivePage = await request('GET', '/admin/departments/create', { jar });
  const inactive = await request('POST', '/admin/departments', {
    jar,
    body: {
      _csrf: csrfFrom(inactivePage.text),
      department_name: deptB,
      description: '',
      status: 'Inactive'
    }
  });
  const deptBId = idFromLocation(inactive.headers.get('location'));
  if (deptBId) created.departments.push(deptBId);
  const inactiveList = await request(
    'GET',
    `/admin/departments?search=${encodeURIComponent(deptB)}&status=Inactive`,
    { jar }
  );
  check(
    'inactive department filter',
    inactive.status === 302 && deptBId > 0 && inactiveList.status === 200 && inactiveList.text.includes(deptB)
  );

  const engineeringPage = await request('GET', `/admin/departments/${engineering.id}`, { jar });
  check(
    'department details include linked records',
    engineeringPage.status === 200 &&
      engineeringPage.text.includes('Software Engineer') &&
      engineeringPage.text.includes(engineerEmployee.first_name) &&
      engineeringPage.text.includes(String(engineering.employee_count))
  );
  const blockedDepartment = await request('POST', `/admin/departments/${engineering.id}/delete`, {
    jar,
    body: {
      _csrf: csrfFrom(engineeringPage.text),
      return_to: `/admin/departments/${engineering.id}`
    }
  });
  const blockedDepartmentPage = await request('GET', blockedDepartment.headers.get('location'), { jar });
  const engineeringStillThere = await request('GET', `/api/departments/${engineering.id}`);
  check(
    'department delete is blocked while records are linked',
    blockedDepartment.status === 302 &&
      blockedDepartmentPage.text.includes('Cannot delete this department') &&
      blockedDepartmentPage.text.includes('employee') &&
      engineeringStillThere.status === 200
  );

  const missingDepartment = await request('GET', '/admin/departments/999999', { jar });
  check('missing department is a 404', missingDepartment.status === 404 && missingDepartment.text.includes('That department does not exist.'));

  const designationList = await request('GET', '/admin/designations', { jar });
  check(
    'designation list renders',
    designationList.status === 200 &&
      designationList.text.includes('Designation management') &&
      designationList.text.includes('Software Engineer') &&
      designationList.text.includes('Engineering')
  );

  const designationSearch = await request(
    'GET',
    `/admin/designations?search=Software&department_id=${engineering.id}`,
    { jar }
  );
  check(
    'designation search and department filter',
    designationSearch.status === 200 &&
      designationSearch.text.includes('Software Engineer') &&
      designationSearch.text.includes('value="Software"') &&
      !designationSearch.text.includes('HR Manager')
  );

  const designationMissing = await request('GET', '/admin/designations?search=zzznomatch', { jar });
  check(
    'designation search empty state',
    designationMissing.status === 200 && designationMissing.text.includes('No designations match these filters.')
  );

  const designationPage = await request('GET', '/admin/designations?limit=1', { jar });
  check(
    'designation pagination',
    designationPage.status === 200 && designationPage.text.includes('Page 1 of') && designationPage.text.includes('page=2')
  );

  const prefilled = await request('GET', `/admin/designations/create?department_id=${deptAId}`, { jar });
  check(
    'create designation form loads departments',
    prefilled.status === 200 && prefilled.text.includes(`value="${deptAId}" selected`) && prefilled.text.includes(deptA)
  );

  const firstDesignation = await request('POST', '/admin/designations', {
    jar,
    body: {
      _csrf: csrfFrom(prefilled.text),
      designation_name: sharedName,
      department_id: String(deptAId),
      description: 'Shared title in the first department'
    }
  });
  const sharedAId = idFromLocation(firstDesignation.headers.get('location'));
  if (sharedAId) created.designations.push(sharedAId);
  const sharedView = await request('GET', `/admin/designations/${sharedAId}`, { jar });
  check(
    'create designation',
    firstDesignation.status === 302 &&
      sharedView.status === 200 &&
      sharedView.text.includes(`${sharedName} was added.`) &&
      sharedView.text.includes(deptA) &&
      sharedView.text.includes('No employees are assigned to this designation.')
  );

  const duplicateDesignation = await request('POST', '/admin/designations', {
    jar,
    body: {
      _csrf: csrfFrom(sharedView.text),
      designation_name: sharedName,
      department_id: String(deptAId),
      description: 'Duplicate'
    }
  });
  check(
    'duplicate designation in one department is rejected',
    duplicateDesignation.status === 422 &&
      duplicateDesignation.text.includes('This designation already exists in the selected department')
  );

  const secondPage = await request('GET', `/admin/designations/create?department_id=${deptBId}`, { jar });
  const secondDesignation = await request('POST', '/admin/designations', {
    jar,
    body: {
      _csrf: csrfFrom(secondPage.text),
      designation_name: sharedName,
      department_id: String(deptBId),
      description: 'Same title in another department'
    }
  });
  const sharedBId = idFromLocation(secondDesignation.headers.get('location'));
  if (sharedBId) created.designations.push(sharedBId);
  check('same designation name is allowed in another department', secondDesignation.status === 302 && sharedBId > 0);

  const moverPage = await request('GET', `/admin/designations/create?department_id=${deptBId}`, { jar });
  const mover = await request('POST', '/admin/designations', {
    jar,
    body: {
      _csrf: csrfFrom(moverPage.text),
      designation_name: moverName,
      department_id: String(deptBId),
      description: 'Moves to the other department'
    }
  });
  const moverId = idFromLocation(mover.headers.get('location'));
  if (moverId) created.designations.push(moverId);
  const moverEdit = await request('GET', `/admin/designations/${moverId}/edit`, { jar });
  const moved = await request('POST', `/admin/designations/${moverId}/update`, {
    jar,
    body: {
      _csrf: csrfFrom(moverEdit.text),
      designation_name: moverName,
      department_id: String(deptAId),
      description: 'Moved safely'
    }
  });
  const movedView = await request('GET', `/admin/designations/${moverId}`, { jar });
  const movedApi = await request('GET', `/api/designations/${moverId}`);
  check(
    'designation can change department when nobody holds it',
    moved.status === 302 &&
      movedView.text.includes('Designation details were saved.') &&
      movedView.text.includes('Moved safely') &&
      movedView.text.includes(deptA) &&
      Number(movedApi.json.data.department_id) === deptAId
  );

  const clashEdit = await request('GET', `/admin/designations/${sharedBId}/edit`, { jar });
  const clash = await request('POST', `/admin/designations/${sharedBId}/update`, {
    jar,
    body: {
      _csrf: csrfFrom(clashEdit.text),
      designation_name: sharedName,
      department_id: String(deptAId),
      description: 'Should stay put'
    }
  });
  const clashApi = await request('GET', `/api/designations/${sharedBId}`);
  check(
    'moving onto an existing name is rejected',
    clash.status === 422 &&
      clash.text.includes('already exists in the selected department') &&
      Number(clashApi.json.data.department_id) === deptBId
  );

  const occupiedEdit = await request('GET', `/admin/designations/${softwareEngineer.id}/edit`, { jar });
  const employeeBefore = await request('GET', `/api/employees/${engineerEmployee.id}`);
  const occupied = await request('POST', `/admin/designations/${softwareEngineer.id}/update`, {
    jar,
    body: {
      _csrf: csrfFrom(occupiedEdit.text),
      designation_name: softwareEngineer.designation_name,
      department_id: String(finance.id),
      description: softwareEngineer.description || ''
    }
  });
  const occupiedApi = await request('GET', `/api/designations/${softwareEngineer.id}`);
  const employeeAfter = await request('GET', `/api/employees/${engineerEmployee.id}`);
  check(
    'occupied designation cannot change department',
    occupiedEdit.text.includes('This designation stays in') &&
      occupied.status === 422 &&
      occupied.text.includes('Cannot move a designation') &&
      Number(occupiedApi.json.data.department_id) === Number(softwareEngineer.department_id) &&
      employeeAfter.json.data.department_id === employeeBefore.json.data.department_id &&
      employeeAfter.json.data.designation_id === employeeBefore.json.data.designation_id
  );

  const occupiedView = await request('GET', `/admin/designations/${softwareEngineer.id}`, { jar });
  check(
    'designation details list an employee',
    occupiedView.status === 200 && occupiedView.text.includes(engineerEmployee.first_name)
  );
  const blockedDesignation = await request('POST', `/admin/designations/${softwareEngineer.id}/delete`, {
    jar,
    body: {
      _csrf: csrfFrom(occupiedView.text),
      return_to: `/admin/designations/${softwareEngineer.id}`
    }
  });
  const blockedDesignationPage = await request('GET', blockedDesignation.headers.get('location'), { jar });
  check(
    'designation delete is blocked while employees are assigned',
    blockedDesignation.status === 302 &&
      blockedDesignationPage.text.includes('Cannot delete this designation') &&
      blockedDesignationPage.text.includes('employee')
  );

  const noCsrf = await request('POST', `/admin/departments/${deptAId}/delete`, {
    jar,
    body: { return_to: `/admin/departments/${deptAId}` }
  });
  check('delete without csrf is forbidden', noCsrf.status === 403 && noCsrf.text.includes('form expired'));

  const deleteMoverPage = await request('GET', `/admin/designations/${moverId}`, { jar });
  const deletedMover = await request('POST', `/admin/designations/${moverId}/delete`, {
    jar,
    body: { _csrf: csrfFrom(deleteMoverPage.text), return_to: `/admin/designations/${moverId}` }
  });
  const deletedMoverList = await request('GET', deletedMover.headers.get('location'), { jar });
  const moverGone = await request('GET', `/api/designations/${moverId}`);
  check(
    'empty designation can be deleted',
    deletedMover.status === 302 &&
      deletedMoverList.text.includes(`${moverName} was deleted.`) &&
      moverGone.status === 404
  );
  created.designations = created.designations.filter((id) => id !== moverId);

  const deleteSharedA = await request('GET', `/admin/designations/${sharedAId}`, { jar });
  await request('POST', `/admin/designations/${sharedAId}/delete`, {
    jar,
    body: { _csrf: csrfFrom(deleteSharedA.text) }
  });
  const deleteSharedB = await request('GET', `/admin/designations/${sharedBId}`, { jar });
  await request('POST', `/admin/designations/${sharedBId}/delete`, {
    jar,
    body: { _csrf: csrfFrom(deleteSharedB.text) }
  });

  const deleteDeptPage = await request('GET', `/admin/departments/${deptAId}`, { jar });
  const deletedDept = await request('POST', `/admin/departments/${deptAId}/delete`, {
    jar,
    body: { _csrf: csrfFrom(deleteDeptPage.text) }
  });
  const deletedDeptList = await request('GET', '/admin/departments', { jar });
  const deptGone = await request('GET', `/api/departments/${deptAId}`);
  check(
    'empty department can be deleted',
    deletedDept.status === 302 && deletedDeptList.text.includes(`${deptA} was deleted.`) && deptGone.status === 404
  );
  created.departments = created.departments.filter((id) => id !== deptAId);

  const employees = await request('GET', '/admin/employees', { jar });
  const employeeForm = await request('GET', '/admin/employees/create', { jar });
  const dependent = await request('GET', `/api/designations?department_id=${engineering.id}`);
  const dashboard = await request('GET', '/admin/dashboard', { jar });
  check('employee list still renders', employees.status === 200 && employees.text.includes('Employee management'));
  check(
    'employee form still lists departments',
    employeeForm.status === 200 && employeeForm.text.includes('Engineering') && employeeForm.text.includes('name="department_id"')
  );
  check(
    'designation dropdown api still filters by department',
    dependent.status === 200 &&
      dependent.json.data.length > 0 &&
      dependent.json.data.every((row) => row.department_id === engineering.id)
  );
  check('dashboard still renders', dashboard.status === 200 && dashboard.text.includes('Dashboard'));

  if (failures.length) {
    throw new Error(`${failures.length} check(s) failed`);
  }

  console.log('Department and designation admin checks passed.');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(cleanup);
