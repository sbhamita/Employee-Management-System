const PLACEHOLDER_SECRETS = new Set([
  'replace-with-a-long-random-string',
  'dev-only-session-secret',
  'dev-session-secret-change-me'
]);

function isProduction() {
  return process.env.NODE_ENV === 'production';
}

function required(name, fallback) {
  const value = process.env[name];

  if (value !== undefined && String(value).trim() !== '') {
    return String(value).trim();
  }

  if (!isProduction() && fallback !== undefined) {
    return fallback;
  }

  throw new Error(`${name} must be set.`);
}

function validateEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';

  if (!['development', 'production', 'test'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, production, or test.');
  }

  const port = Number(process.env.PORT || 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535.');
  }

  required('DB_HOST', 'localhost');
  required('DB_USER', 'root');
  required('DB_NAME', 'employee_management');

  const dbPort = Number(process.env.DB_PORT || 3306);

  if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
    throw new Error('DB_PORT must be an integer from 1 to 65535.');
  }

  if (isProduction()) {
    const secret = process.env.SESSION_SECRET || '';

    if (!secret) {
      throw new Error('SESSION_SECRET must be set when NODE_ENV is production.');
    }

    if (PLACEHOLDER_SECRETS.has(secret) || secret.length < 32) {
      throw new Error('SESSION_SECRET must be a unique value of at least 32 characters in production.');
    }

    if (process.env.CORS_ORIGIN === '*') {
      throw new Error('CORS_ORIGIN cannot be * in production.');
    }
  }

  return {
    nodeEnv,
    port,
    isProduction: isProduction()
  };
}

module.exports = {
  validateEnv,
  isProduction
};
