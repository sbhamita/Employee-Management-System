const rateLimit = require('express-rate-limit');

function jsonLimitHandler(message) {
  return (req, res) => {
    res.status(429).json({
      success: false,
      message,
      errors: []
    });
  };
}

const apiRateLimit = rateLimit({
  windowMs: Number(process.env.API_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT_MAX) || 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonLimitHandler('Too many requests. Please try again later.')
});

const adminMutationRateLimit = rateLimit({
  windowMs: Number(process.env.ADMIN_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.ADMIN_RATE_LIMIT_MAX) || 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip(req) {
    return req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS';
  },
  handler(req, res) {
    if ((req.headers.accept || '').includes('application/json') || req.originalUrl.startsWith('/api/')) {
      return jsonLimitHandler('Too many administrative requests. Please try again later.')(req, res);
    }

    return res.status(429).render('errors/500', {
      title: 'Too many requests',
      message: 'Too many administrative requests. Please wait and try again.'
    });
  }
});

module.exports = {
  apiRateLimit,
  adminMutationRateLimit
};
