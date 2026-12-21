require('dotenv').config();

const { validateEnv } = require('./config/env');
const logger = require('./utils/logger');

let config;

try {
  config = validateEnv();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const app = require('./app');
const { pool, testConnection, describeConnectionError } = require('./config/database');

const PORT = config.port;

async function closePool() {
  const store = app.get('sessionStore');

  if (store && typeof store.close === 'function') {
    try {
      await store.close();
    } catch (error) {
      logger.error('Session store did not close cleanly', { message: error.message });
    }
  }

  try {
    await pool.end();
  } catch (error) {
    logger.error('MySQL pool did not close cleanly', { message: error.message });
  }
}

function listen() {
  const server = app.listen(PORT, () => {
    if (!server.listening) {
      return;
    }

    logger.info('Employee Management System started', {
      port: PORT,
      environment: config.nodeEnv
    });
    console.log(`Employee Management System running at http://localhost:${PORT}`);
    console.log(`Environment: ${config.nodeEnv}`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      logger.error('Port is already in use', { port: PORT });
      console.error(
        `Port ${PORT} is already in use. Stop the other process using that port, or set a different PORT in .env.`
      );
    } else {
      logger.error('Server failed to start', { message: error.message });
      console.error('Server failed to start:', error.message);
    }
    closePool().finally(() => process.exit(1));
  });

  let shuttingDown = false;

  function shutdown(signal) {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    logger.info('Shutdown started', { signal });
    console.log(`${signal} received. Closing the HTTP server and MySQL pool.`);

    server.close(() => {
      closePool().finally(() => process.exit(0));
    });

    setTimeout(() => {
      logger.error('Forced shutdown after the server did not close in time');
      console.error('Forced shutdown after the server did not close in time.');
      process.exit(1);
    }, 10000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

async function start() {
  try {
    const info = await testConnection();
    logger.info('MySQL pool connected', { database: info.databaseName });
    console.log(`MySQL pool connected to "${info.databaseName}".`);
  } catch (error) {
    logger.error('MySQL connection failed', { code: error.code || 'unknown' });
    console.error(describeConnectionError(error));

    if (config.isProduction) {
      console.error('Production startup stopped because MySQL is unavailable.');
      await closePool();
      process.exit(1);
    }

    console.error('The HTTP server will still start so existing pages remain available.');
  }

  listen();
}

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    message: reason && reason.message ? reason.message : 'unknown'
  });

  if (config.isProduction) {
    closePool().finally(() => process.exit(1));
  }
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { message: error.message });
  closePool().finally(() => process.exit(1));
});

start();
