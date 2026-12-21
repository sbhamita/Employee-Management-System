const rateLimit = require('express-rate-limit');

const loginRateLimit = rateLimit({
  windowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many login attempts. Please try again later.',
  handler(req, res) {
    res.status(429).render('auth/login', {
      title: 'Admin login',
      email: req.body && req.body.email ? String(req.body.email) : '',
      error: 'Too many login attempts. Please wait and try again.',
      notice: '',
      csrfToken: req.session && req.session.csrfToken,
      remembered: false
    });
  }
});

module.exports = loginRateLimit;
