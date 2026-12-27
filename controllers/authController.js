const { isProduction, sessionMaxAge, rememberMaxAge } = require('../config/session');
const { ensureCsrfToken, rotateCsrfToken } = require('../middleware/csrf');
const authService = require('../services/authService');
const logger = require('../utils/logger');

function loginNotice(req) {
  if (req.query.expired === '1') {
    return 'Your session has expired. Please sign in again.';
  }

  if (req.query.loggedOut === '1') {
    return 'You have been signed out.';
  }

  return '';
}

function loginPage(req, res) {
  ensureCsrfToken(req, res, () => {
    res.render('auth/login', {
      title: 'Admin login',
      email: '',
      error: '',
      notice: loginNotice(req),
      noticeType: req.query.expired === '1' ? 'warning' : 'success',
      csrfToken: res.locals.csrfToken,
      remembered: false
    });
  });
}

function login(req, res, next) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const remembered = req.body.remember === 'on' || req.body.remember === 'true';

  authService
    .authenticate(email, req.body.password)
    .then((admin) => {
      if (!admin) {
        logger.warn('Admin form login rejected');
        return res.status(401).render('auth/login', {
          title: 'Admin login',
          email,
          error: 'Invalid email or password.',
          notice: '',
          csrfToken: req.session.csrfToken,
          remembered
        });
      }

      req.session.regenerate((error) => {
        if (error) {
          return next(error);
        }

        req.session.admin = admin;
        logger.info('Admin signed in', { adminId: admin.id, role: admin.role });
        rotateCsrfToken(req);
        req.session.cookie.maxAge = remembered ? rememberMaxAge : sessionMaxAge;

        return req.session.save((saveError) => {
          if (saveError) {
            return next(saveError);
          }

          return res.redirect('/admin/dashboard');
        });
      });
    })
    .catch(next);
}

function logout(req, res, next) {
  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }

    res.clearCookie('ems.sid', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction
    });
    return res.redirect('/admin/login?loggedOut=1');
  });
}

module.exports = {
  loginNotice,
  loginPage,
  login,
  logout
};
