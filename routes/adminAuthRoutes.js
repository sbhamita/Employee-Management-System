const express = require('express');
const { body, validationResult } = require('express-validator');
const authController = require('../controllers/authController');
const { requireAuth, requireGuest } = require('../middleware/authMiddleware');
const { ensureCsrfToken, verifyCsrf } = require('../middleware/csrf');
const loginRateLimit = require('../middleware/loginRateLimit');

const router = express.Router();

const loginRules = [
  body('email').trim().isEmail().withMessage('Enter a valid email address').bail().customSanitizer((value) => value.toLowerCase()),
  body('password').isString().isLength({ min: 1, max: 200 }).withMessage('Password is required')
];

router.use(ensureCsrfToken);

function rejectInvalidLogin(req, res, next) {
  const errors = validationResult(req);

  if (errors.isEmpty()) {
    return next();
  }

  return res.status(422).render('auth/login', {
    title: 'Admin login',
    email: String(req.body.email || '').trim().toLowerCase(),
    error: 'Enter a valid email address and password.',
    notice: '',
    csrfToken: req.session.csrfToken,
    remembered: req.body.remember === 'on' || req.body.remember === 'true'
  });
}

router.get('/login', requireGuest, authController.loginPage);
router.post('/login', requireGuest, verifyCsrf, loginRules, rejectInvalidLogin, loginRateLimit, authController.login);
router.post('/logout', requireAuth, verifyCsrf, authController.logout);

module.exports = router;
