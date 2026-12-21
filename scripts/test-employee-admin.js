require('dotenv').config();

const fs = require('fs');
const path = require('path');

const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const failures = [];
let sessionJar = null;
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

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

async function request(method, urlPath, { jar, body, form, json, headers = {}, redirect = 'manual' } = {}) {
  const requestHeaders = { ...headers };
  const cookies = jar || sessionJar;

  if (cookies && Object.keys(cookies).length) {
    requestHeaders.Cookie = cookieHeader(cookies);
  }

  let payload;

  if (form) {
    payload = form;
  } else if (json) {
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
      // The server may still be restarting after a file change.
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

function employeeForm(csrf, fields, file) {
  const form = new FormData();
  form.append('_csrf', csrf);
  Object.entries(fields).forEach(([key, value]) => form.append(key, value == null ? '' : String(value)));

  if (file) {
    form.append('profile_image', new Blob([file.buffer], { type: file.type }), file.name);
  }

  return form;
}

const validFields = {
  first_name: 'Phase',
  last_name: 'Six',
  gender: 'Other',
  date_of_birth: '1994-04-12',
  address: '12 Test Lane',
  phone: '9876543210',
  department_id: '',
  designation_id: '',
  joining_date: '2024-01-15',
  salary: '45000',
  employment_status: 'Active'
};

async function main() {
  await waitForLogin();

  const guest = await request('GET', '/admin/employees');
  check('guest list redirects to login', guest.status === 302 && guest.headers.get('location') === '/admin/login');

  const jar = {};
  const signedIn = await login(jar);
  sessionJar = jar;
  check('admin can sign in', signedIn.status === 302);

  const departments = await request('GET', '/api/departments');
  const designations = await request('GET', '/api/designations');
  const departmentPayload = JSON.parse(departments.text);
  const designationPayload = JSON.parse(designations.text);
  const departmentRows = departmentPayload.data;
  const designationRows = designationPayload.data;
  const firstDepartment = departmentRows[0];
  const firstDesignation = designationRows.find((row) => row.department_id === firstDepartment.id);
  const otherDesignation = designationRows.find((row) => row.department_id !== firstDepartment.id);
  validFields.department_id = firstDepartment.id;
  validFields.designation_id = firstDesignation.id;

  const dependent = await request('GET', `/api/designations?department_id=${firstDepartment.id}`);
  const dependentRows = JSON.parse(dependent.text).data;
  check(
    'designations can be loaded for one department',
    dependent.status === 200 && dependentRows.length > 0 && dependentRows.every((row) => row.department_id === firstDepartment.id)
  );

  const list = await request('GET', '/admin/employees', { jar });
  check('employee list renders', list.status === 200 && list.text.includes('Employee management') && list.text.includes('Add employee'));
  check('list uses a database employee', list.text.includes('EMP001') || list.text.includes('Priya'));

  const search = await request('GET', '/admin/employees?search=Priya&limit=10', { jar });
  check('search finds Priya', search.status === 200 && search.text.includes('Priya') && search.text.includes('value="Priya"'));

  const blankFilters = await request(
    'GET',
    '/admin/employees?search=Priya&department_id=1&designation_id=&status=&limit=10',
    { jar }
  );
  check(
    'blank filter fields are ignored',
    blankFilters.status === 200
      && blankFilters.text.includes('1 employee')
      && blankFilters.text.includes('Priya')
      && !blankFilters.text.includes('must be a positive integer')
  );

  const missingSearch = await request('GET', '/admin/employees?search=zzznomatch', { jar });
  check('search empty state', missingSearch.status === 200 && missingSearch.text.includes('No employees match these filters.'));

  const filtered = await request(
    'GET',
    `/admin/employees?department_id=${firstDepartment.id}&designation_id=${firstDesignation.id}&status=Active&sort=name&order=asc&limit=10`,
    { jar }
  );
  check('filters stay in the form', filtered.status === 200 && filtered.text.includes(`value="${firstDepartment.id}" selected`));

  const page = await request('GET', '/admin/employees?limit=1&page=1&search=a', { jar });
  check(
    'pagination keeps the search',
    page.status === 200 && page.text.includes('Page 1 of') && (page.text.includes('search=a') || page.text.includes('Showing'))
  );

  const badQuery = await request('GET', '/admin/employees?status=Nope', { jar });
  check('invalid filter is rejected', badQuery.status === 200 && badQuery.text.includes('Status must be Active or Inactive'));

  const createPage = await request('GET', '/admin/employees/create', { jar });
  const createToken = csrfFrom(createPage.text);
  check('create form shows the next code', createPage.status === 200 && createPage.text.includes('EMP') && createPage.text.includes('employee-form.js'));

  const stamp = Date.now();
  const email = `phase6.${stamp}@ems.local`;
  const created = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(createToken, { ...validFields, email, last_name: 'Six' }, {
      buffer: png,
      type: 'image/png',
      name: 'phase6.png'
    })
  });
  const createdLocation = created.headers.get('location') || '';
  const createdId = createdLocation.split('/').pop();
  check('valid employee is saved', created.status === 302 && /^\/admin\/employees\/\d+$/.test(createdLocation), createdLocation);

  const details = await request('GET', createdLocation, { jar });
  const imageMatch = details.text.match(/\/uploads\/employees\/[^"]+/);
  check('details page shows the new employee', details.status === 200 && details.text.includes(email) && details.text.includes('Personal information'));
  check('uploaded image is served', Boolean(imageMatch));

  if (imageMatch) {
    const image = await request('GET', imageMatch[0], { jar });
    check('profile image file exists', image.status === 200 && image.headers.get('content-type').includes('image/png'));
  }

  const duplicate = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(csrfFrom((await request('GET', '/admin/employees/create', { jar })).text), {
      ...validFields,
      email
    })
  });
  check('duplicate email is rejected', duplicate.status === 422 && duplicate.text.includes('already exists'));

  const invalid = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(csrfFrom((await request('GET', '/admin/employees/create', { jar })).text), {
      ...validFields,
      email: 'not-an-email',
      salary: '-5',
      phone: 'abc',
      first_name: ''
    })
  });
  check(
    'invalid fields are shown on the form',
    invalid.status === 422
      && invalid.text.includes('First name is required')
      && invalid.text.includes('valid email')
      && invalid.text.includes('Salary must be a number')
  );

  const badDepartment = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(csrfFrom((await request('GET', '/admin/employees/create', { jar })).text), {
      ...validFields,
      email: `dept.${stamp}@ems.local`,
      department_id: 999999,
      designation_id: firstDesignation.id
    })
  });
  check('unknown department is rejected', badDepartment.status === 422 && badDepartment.text.includes('Department does not exist'));

  const badDesignation = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(csrfFrom((await request('GET', '/admin/employees/create', { jar })).text), {
      ...validFields,
      email: `desig.${stamp}@ems.local`,
      department_id: firstDepartment.id,
      designation_id: otherDesignation.id
    })
  });
  check('designation from another department is rejected', badDesignation.status === 422 && badDesignation.text.includes('does not belong'));

  const badFile = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(
      csrfFrom((await request('GET', '/admin/employees/create', { jar })).text),
      { ...validFields, email: `file.${stamp}@ems.local` },
      { buffer: Buffer.from('not an image'), type: 'image/jpeg', name: 'fake.jpg' }
    )
  });
  check('fake image is rejected', badFile.status === 422 && badFile.text.includes('real JPG, PNG, or WEBP'));

  const executable = await request('POST', '/admin/employees', {
    jar,
    form: employeeForm(
      csrfFrom((await request('GET', '/admin/employees/create', { jar })).text),
      { ...validFields, email: `exe.${stamp}@ems.local` },
      { buffer: Buffer.from('MZ'), type: 'application/octet-stream', name: 'payload.exe' }
    )
  });
  check('executable upload is rejected', executable.status === 422 && executable.text.includes('JPG, PNG, or WEBP'));

  const missing = await request('GET', '/admin/employees/999999', { jar });
  check('missing employee returns 404', missing.status === 404 && missing.text.includes('does not exist'));

  const editPage = await request('GET', `/admin/employees/${createdId}/edit`, { jar });
  check('edit form is prefilled', editPage.status === 200 && editPage.text.includes(email) && editPage.text.includes('value="Phase"'));

  const secondDepartment = departmentRows.find((row) => row.id !== firstDepartment.id);
  const secondDesignation = designationRows.find((row) => row.department_id === secondDepartment.id);
  const updated = await request('POST', `/admin/employees/${createdId}/update`, {
    jar,
    form: employeeForm(
      csrfFrom(editPage.text),
      {
        ...validFields,
        email,
        first_name: 'Updated',
        department_id: secondDepartment.id,
        designation_id: secondDesignation.id,
        employment_status: 'Inactive'
      },
      { buffer: png, type: 'image/png', name: 'replacement.png' }
    )
  });
  check('employee update redirects to details', updated.status === 302 && updated.headers.get('location') === `/admin/employees/${createdId}`);

  const updatedPage = await request('GET', `/admin/employees/${createdId}`, { jar });
  const newImage = updatedPage.text.match(/\/uploads\/employees\/[^"]+/);
  check(
    'updated details are stored',
    updatedPage.status === 200
      && updatedPage.text.includes('Updated')
      && updatedPage.text.includes(secondDesignation.designation_name)
      && updatedPage.text.includes('Inactive')
  );
  check('replacement image is different', Boolean(newImage) && imageMatch && newImage[0] !== imageMatch[0]);

  if (imageMatch) {
    const oldImage = await request('GET', imageMatch[0], { jar });
    check('old profile image was removed', oldImage.status === 404);
  }

  const duplicateEdit = await request('POST', `/admin/employees/${createdId}/update`, {
    jar,
    form: employeeForm(csrfFrom((await request('GET', `/admin/employees/${createdId}/edit`, { jar })).text), {
      ...validFields,
      email: 'priya.sharma@ems.local',
      department_id: secondDepartment.id,
      designation_id: secondDesignation.id
    })
  });
  check('update blocks a duplicate email', duplicateEdit.status === 422 && duplicateEdit.text.includes('already exists'));

  const priya = await request('GET', '/api/employees?search=Priya');
  const priyaId = JSON.parse(priya.text).data[0].id;
  const priyaPage = await request('GET', `/admin/employees/${priyaId}`, { jar });
  const blocked = await request('POST', `/admin/employees/${priyaId}/delete`, {
    jar,
    body: { _csrf: csrfFrom(priyaPage.text) }
  });
  check('delete with attendance is refused', blocked.status === 302);
  const blockedPage = await request('GET', blocked.headers.get('location'), { jar });
  check('delete refusal explains the related records', blockedPage.text.includes('Cannot delete') && blockedPage.text.includes('attendance'));
  const priyaStill = await request('GET', `/api/employees/${priyaId}`);
  check('refused delete keeps the employee', priyaStill.status === 200);

  const noCsrf = await request('POST', `/admin/employees/${createdId}/delete`, { jar, body: {} });
  check('delete without CSRF is forbidden', noCsrf.status === 403);

  const deletePage = await request('GET', `/admin/employees/${createdId}`, { jar });
  const removed = await request('POST', `/admin/employees/${createdId}/delete`, {
    jar,
    body: { _csrf: csrfFrom(deletePage.text) }
  });
  check('employee without history can be deleted', removed.status === 302 && removed.headers.get('location') === '/admin/employees');
  const afterDelete = await request('GET', removed.headers.get('location'), { jar });
  check('delete success is announced', afterDelete.text.includes('was deleted'));
  const gone = await request('GET', `/api/employees/${createdId}`);
  check('deleted employee is gone from the API', gone.status === 404);

  if (newImage) {
    const removedFile = path.join(__dirname, '../public', newImage[0]);
    check('deleted employee image file is removed', !fs.existsSync(removedFile));
  }

  const apiList = await request('GET', '/api/employees?limit=1');
  check('employee API list still works', apiList.status === 200 && JSON.parse(apiList.text).success === true);

  const dashboard = await request('GET', '/admin/dashboard', { jar });
  check('dashboard still opens', dashboard.status === 200 && dashboard.text.includes('Welcome back'));

  if (failures.length) {
    console.error(`\n${failures.length} employee admin check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('\nAll employee admin checks passed.');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
