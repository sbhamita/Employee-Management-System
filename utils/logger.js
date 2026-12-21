const fs = require('fs');
const path = require('path');
const pino = require('pino');

const logsDirectory = path.join(__dirname, '..', 'logs');
const logFile = path.join(logsDirectory, 'app.log');
const maxBytes = 5 * 1024 * 1024;
const maxFiles = 5;
const isProduction = process.env.NODE_ENV === 'production';

const redact = {
  paths: [
    'password',
    'passwordHash',
    'SESSION_SECRET',
    'DB_PASSWORD',
    'cookie',
    'req.headers.cookie',
    'req.headers.authorization',
    'email',
    'phone',
    'salary'
  ],
  censor: '[redacted]'
};

function rotateIfNeeded() {
  if (!fs.existsSync(logFile)) {
    return;
  }

  const size = fs.statSync(logFile).size;

  if (size < maxBytes) {
    return;
  }

  for (let index = maxFiles - 1; index >= 1; index -= 1) {
    const source = `${logFile}.${index}`;
    const target = `${logFile}.${index + 1}`;

    if (fs.existsSync(source)) {
      fs.renameSync(source, target);
    }
  }

  fs.renameSync(logFile, `${logFile}.1`);

  const oldest = `${logFile}.${maxFiles + 1}`;
  if (fs.existsSync(oldest)) {
    fs.rmSync(oldest, { force: true });
  }
}

function destination() {
  if (!isProduction) {
    return undefined;
  }

  fs.mkdirSync(logsDirectory, { recursive: true });
  rotateIfNeeded();
  return pino.destination({ dest: logFile, sync: false });
}

const logger = pino(
  {
    level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
    redact,
    base: { service: 'employee-ms' },
    timestamp: pino.stdTimeFunctions.isoTime
  },
  destination()
);

function write(level, message, fields) {
  if (isProduction) {
    rotateIfNeeded();
  }

  logger[level](fields || {}, message);
}

module.exports = {
  logger,
  debug(message, fields) {
    write('debug', message, fields);
  },
  info(message, fields) {
    write('info', message, fields);
  },
  warn(message, fields) {
    write('warn', message, fields);
  },
  error(message, fields) {
    write('error', message, fields);
  }
};
