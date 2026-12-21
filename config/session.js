const session = require('express-session');

const isProduction = process.env.NODE_ENV === 'production';
const sessionMaxAge = Number(process.env.SESSION_MAX_AGE) || 60 * 60 * 1000;
const rememberMaxAge = 14 * 24 * 60 * 60 * 1000;

function sessionCookieOptions(maxAge = sessionMaxAge) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge,
    path: '/'
  };
}

function buildSessionStore() {
  const useMysqlStore = isProduction || process.env.SESSION_STORE === 'mysql';

  if (!useMysqlStore) {
    return null;
  }

  const MySQLStore = require('express-mysql-session')(session);

  return new MySQLStore({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'employee_management',
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000,
    expiration: rememberMaxAge,
    createDatabaseTable: true,
    endConnectionOnClose: true,
    schema: {
      tableName: 'sessions',
      columnNames: {
        session_id: 'session_id',
        expires: 'expires',
        data: 'data'
      }
    }
  });
}

function buildSessionMiddleware() {
  if (isProduction && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be set when NODE_ENV is production.');
  }

  const store = buildSessionStore();
  const middleware = session({
    name: 'ems.sid',
    secret: process.env.SESSION_SECRET || 'dev-only-session-secret',
    resave: false,
    saveUninitialized: false,
    store: store || undefined,
    cookie: sessionCookieOptions()
  });

  return { middleware, store };
}

module.exports = {
  isProduction,
  sessionMaxAge,
  rememberMaxAge,
  sessionCookieOptions,
  buildSessionMiddleware
};
