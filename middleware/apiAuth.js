const AppError = require('../utils/AppError');

function requireApiAuth(req, res, next) {
  if (req.session && req.session.admin) {
    res.locals.admin = req.session.admin;
    return next();
  }

  return next(new AppError('Authentication required', 401));
}

function requireApiRole(...roles) {
  return (req, res, next) => {
    requireApiAuth(req, res, (error) => {
      if (error) {
        return next(error);
      }

      if (!roles.includes(req.session.admin.role)) {
        return next(new AppError('You do not have access to this resource', 403));
      }

      return next();
    });
  };
}

module.exports = {
  requireApiAuth,
  requireApiRole
};
