require('dotenv').config();

const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');
const bcrypt = require('bcrypt');
const authService = require('../services/authService');
const Admin = require('../models/Admin');
const { pool } = require('../config/database');

const baseUrl = process.env.API_BASE_URL || 'http://127.0.0.1:3000';
const failures = [];
const createdEmails = [];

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

async function request(method, path, { jar, body, redirect = 'manual' } = {}) {
  const headers = { Accept: 'text/html' };

  if (jar && Object.keys(jar).length) {
    headers.Cookie = cookieHeader(jar);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    redirect,
    headers,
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

function latestCookieLifetime(response) {
  const cookies = response.headers.getSetCookie().filter((cookie) => cookie.startsWith('ems.sid='));
  const latest = cookies[cookies.length - 1] || '';
  const match = latest.match(/expires=([^;]+)/i);

  if (!match) {
    return null;
  }

  return new Date(match[1]).getTime() - Date.now();
}

function checkProductionStore() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(__dirname, 'check-session-store.js')], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    let settled = false;

    function finish(result) {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      resolve(result);
    }

    const timer = setTimeout(() => {
      child.kill();
      const error = new Error(`Production session store check timed out. ${output.trim()}`);
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    }, 30000);

    child.stdout.on('data', (chunk) => {
      output += chunk.toString();

      if (output.includes('mysql-store-ready')) {
        child.kill();
        finish({ code: 0, output });
      }
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    child.on('error', (error) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    });
    child.on('exit', (code) => {
      finish({ code, output });
    });
  });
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

async function main() {
  await waitForLogin();

  const stamp = Date.now();
  const adminPassword = `${crypto.randomBytes(18).toString('base64url')}Aa1!`;
  const superPassword = `${crypto.randomBytes(18).toString('base64url')}Aa1!`;
  const adminEmail = `auth.admin.${stamp}@ems.local`;
  const superEmail = `auth.super.${stamp}@ems.local`;
  createdEmails.push(adminEmail, superEmail);

  const admin = await authService.createAdmin({
    name: 'Auth Admin',
    email: adminEmail,
    password: adminPassword,
    role: 'admin'
  });
  const superAdmin = await authService.createAdmin({
    name: 'Auth Super',
    email: superEmail,
    password: superPassword,
    role: 'super_admin'
  });
  check('created accounts omit password', admin.password === undefined && superAdmin.password === undefined);

  try {
    await authService.createAdmin({
      name: 'Auth Admin',
      email: adminEmail,
      password: adminPassword,
      role: 'admin'
    });
    check('duplicate admin is not overwritten', false);
  } catch (error) {
    check('duplicate admin is not overwritten', error.code === 'ADMIN_EXISTS');
  }

  const [seeded] = await pool.query('SELECT password FROM admins WHERE email = ?', ['admin@ems.local']);
  check('seeded password is hashed', seeded.length === 1 && String(seeded[0].password).startsWith('$2'));

  const guestDashboard = await request('GET', '/admin/dashboard');
  check('guest dashboard redirects', guestDashboard.status === 302 && guestDashboard.headers.get('location') === '/admin/login');
  const guestSettings = await request('GET', '/admin/settings');
  check('guest settings redirects', guestSettings.status === 302 && guestSettings.headers.get('location') === '/admin/login');

  const loginPage = await request('GET', '/admin/login', { jar: {} });
  const jar = {};
  const firstPage = await request('GET', '/admin/login', { jar });
  const firstSession = jar['ems.sid'];
  const csrf = csrfFrom(firstPage.text);
  check('login page', firstPage.status === 200 && csrf && firstPage.text.includes('bootstrap'));
  check('login sets ems.sid', Boolean(firstSession));
  check('login cookie is httpOnly', /httponly/i.test(firstPage.headers.getSetCookie().join(';')));
  check('login cookie is SameSite=Lax', /samesite=lax/i.test(firstPage.headers.getSetCookie().join(';')));
  check('development cookie is not Secure', !/;\s*secure/i.test(firstPage.headers.getSetCookie().join(';')));

  const missing = await request('POST', '/admin/login', {
    jar,
    body: { email: adminEmail, password: '', _csrf: csrf }
  });
  check('missing password', missing.status === 422 && missing.text.includes('Enter a valid email address and password.'));

  const missingEmail = await request('POST', '/admin/login', {
    jar,
    body: { email: '', password: 'placeholder-password', _csrf: csrfFrom(missing.text) || csrf }
  });
  check('missing email', missingEmail.status === 422 && missingEmail.text.includes('Enter a valid email address and password.'));

  const invalidEmail = await request('POST', '/admin/login', {
    jar,
    body: { email: 'not-an-email', password: 'placeholder-password', _csrf: csrfFrom(missingEmail.text) || csrf }
  });
  check('invalid email', invalidEmail.status === 422 && invalidEmail.text.includes('Enter a valid email address and password.'));

  const badToken = await request('POST', '/admin/login', {
    jar,
    body: { email: adminEmail, password: adminPassword, _csrf: 'not-the-token' }
  });
  check('csrf rejected', badToken.status === 403);

  const unknown = await request('POST', '/admin/login', {
    jar,
    body: { email: `missing.${stamp}@ems.local`, password: 'not-the-password', _csrf: csrfFrom(invalidEmail.text) || csrf }
  });
  check(
    'unknown account message',
    unknown.status === 401 && unknown.text.includes('Invalid email or password.') && !unknown.text.includes('$2')
  );

  const wrong = await request('POST', '/admin/login', {
    jar,
    body: { email: adminEmail, password: 'wrong-password-value', _csrf: csrfFrom(unknown.text) }
  });
  check('wrong password message', wrong.status === 401 && wrong.text.includes('Invalid email or password.'));

  const fresh = {};
  const freshPage = await request('GET', '/admin/login', { jar: fresh });
  const beforeLogin = fresh['ems.sid'];
  const signedIn = await request('POST', '/admin/login', {
    jar: fresh,
    body: {
      email: adminEmail,
      password: adminPassword,
      _csrf: csrfFrom(freshPage.text)
    }
  });
  const setCookie = signedIn.headers.getSetCookie().join(';');
  check('valid login redirects', signedIn.status === 302 && signedIn.headers.get('location') === '/admin/dashboard');
  check('session id regenerated', Boolean(beforeLogin) && fresh['ems.sid'] && fresh['ems.sid'] !== beforeLogin);
  check('login cookie stays httpOnly', /httponly/i.test(setCookie) && /samesite=lax/i.test(setCookie));

  const dashboard = await request('GET', '/admin/dashboard', { jar: fresh });
  check('dashboard requires session', dashboard.status === 200 && dashboard.text.includes('Auth Admin'));
  check('dashboard hides password hash', !dashboard.text.includes('$2') && !dashboard.text.includes(adminPassword));
  const dashboardAgain = await request('GET', '/admin/dashboard', { jar: fresh });
  check('session persists', dashboardAgain.status === 200 && dashboardAgain.text.includes(adminEmail));

  const forbidden = await request('GET', '/admin/settings', { jar: fresh });
  check('admin cannot open settings', forbidden.status === 403);

  const superJar = {};
  const superPage = await request('GET', '/admin/login', { jar: superJar });
  const superLogin = await request('POST', '/admin/login', {
    jar: superJar,
    body: {
      email: superEmail,
      password: superPassword,
      _csrf: csrfFrom(superPage.text),
      remember: 'on'
    }
  });
  const rememberLifetime = latestCookieLifetime(superLogin);
  check('super admin login', superLogin.status === 302);
  check(
    'remember me extends cookie',
    rememberLifetime > 13 * 24 * 60 * 60 * 1000 && rememberLifetime < 15 * 24 * 60 * 60 * 1000,
    String(rememberLifetime)
  );
  const settings = await request('GET', '/admin/settings', { jar: superJar });
  check('super admin opens settings', settings.status === 200 && settings.text.includes('super_admin'));

  const loggedOut = await request('POST', '/admin/logout', {
    jar: fresh,
    body: { _csrf: csrfFrom(dashboardAgain.text) }
  });
  check('logout redirects', loggedOut.status === 302 && loggedOut.headers.get('location') === '/admin/login?loggedOut=1');
  check('logout clears session cookie', !fresh['ems.sid']);
  const afterLogout = await request('GET', '/admin/dashboard', { jar: fresh });
  check('dashboard blocked after logout', afterLogout.status === 302 && afterLogout.headers.get('location') === '/admin/login');

  const hourJar = {};
  const hourPage = await request('GET', '/admin/login', { jar: hourJar });
  const hourLogin = await request('POST', '/admin/login', {
    jar: hourJar,
    body: {
      email: adminEmail,
      password: adminPassword,
      _csrf: csrfFrom(hourPage.text)
    }
  });
  const hourLifetime = latestCookieLifetime(hourLogin);
  check(
    'default session max age',
    hourLifetime > 50 * 60 * 1000 && hourLifetime < 70 * 60 * 1000,
    String(hourLifetime)
  );

  const configuredMax = Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10;
  const limitJar = {};
  const limitPage = await request('GET', '/admin/login', { jar: limitJar });
  let limitToken = csrfFrom(limitPage.text);
  let limited = false;
  let lastLimitStatus = 0;
  const attemptBudget = configuredMax > 25 ? 0 : configuredMax + 2;

  if (attemptBudget === 0) {
    check('repeated failures are rate limited', false, 'Set LOGIN_RATE_LIMIT_MAX to 25 or less before npm run auth:test');
  } else {
    for (let attempt = 0; attempt < attemptBudget && !limited; attempt += 1) {
      const response = await request('POST', '/admin/login', {
        jar: limitJar,
        body: {
          email: `nobody.${stamp}@ems.local`,
          password: 'incorrect-password',
          _csrf: limitToken
        }
      });
      lastLimitStatus = response.status;
      limitToken = csrfFrom(response.text) || limitToken;
      limited = response.status === 429;
    }
    check('repeated failures are rate limited', limited, `last status ${lastLimitStatus}`);
  }

  const health = await request('GET', '/health');
  check('health still works', health.status === 200 && health.text.includes('Server is running'));
  const employees = await fetch(`${baseUrl}/api/employees?limit=1`, { headers: { Accept: 'application/json' } });
  const employeeJson = await employees.json();
  check('employee api rejects a missing session', employees.status === 401 && employeeJson.success === false);

  const [sessionTables] = await pool.query("SHOW TABLES LIKE 'sessions'");
  const hadSessions = sessionTables.length > 0;
  const storeCheck = await checkProductionStore();
  check(
    'production session store is mysql',
    storeCheck.code === 0 && storeCheck.output.includes('mysql-store-ready'),
    storeCheck.output.trim()
  );

  if (!hadSessions) {
    await pool.query('DROP TABLE IF EXISTS sessions');
  }

  const compared = await bcrypt.compare(adminPassword, (await Admin.findByEmail(adminEmail)).password);
  check('stored hash matches password', compared === true);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const email of createdEmails) {
      await Admin.removeByEmail(email);
    }

    try {
      await pool.end();
    } catch (error) {
      console.error(error.message);
    }

    if (failures.length || process.exitCode) {
      console.error(`\n${failures.length} check(s) failed.`);
      process.exit(1);
    }

    console.log('\nAll authentication checks passed.');
  });
