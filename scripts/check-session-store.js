require('dotenv').config();

process.env.NODE_ENV = 'production';

const { buildSessionMiddleware } = require('../config/session');

const setup = buildSessionMiddleware();

if (!setup.store) {
  console.error('missing-store');
  process.exit(2);
}

const timer = setTimeout(() => {
  console.error('session-store-timeout');
  process.exit(2);
}, 20000);

setup.store
  .onReady()
  .then(() => {
    clearTimeout(timer);
    console.log('mysql-store-ready');
    process.exit(0);
  })
  .catch((error) => {
    clearTimeout(timer);
    console.error(error && error.message ? error.message : error);
    process.exit(1);
  });
