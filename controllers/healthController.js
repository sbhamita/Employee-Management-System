const { testConnection } = require('../config/database');

async function health(req, res) {
  let database = 'down';

  try {
    await testConnection();
    database = 'up';
  } catch (error) {
    database = 'down';
  }

  const healthy = database === 'up';

  return res.status(healthy ? 200 : 503).json({
    success: healthy,
    message: healthy ? 'Server is running' : 'Database is unavailable',
    data: {
      application: 'up',
      database
    }
  });
}

module.exports = {
  health
};
