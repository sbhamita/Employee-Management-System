const AppError = require('../utils/AppError');
const employeeAuthService = require('../services/employeeAuthService');

async function requireEmployeeAuth(req, res, next) {
  try {
    if (!req.session || !req.session.employee || !req.session.employee.id) {
      return next(new AppError('Authentication required', 401));
    }

    if (req.session.admin) {
      return next(new AppError('Employee authentication required', 403));
    }

    const employee = await employeeAuthService.currentEmployee(req.session.employee.id);

    if (!employee) {
      delete req.session.employee;
      return next(new AppError('Authentication required', 401));
    }

    req.session.employee = employee;
    req.employee = employee;
    res.locals.employee = employee;
    return next();
  } catch (error) {
    return next(error);
  }
}

function rejectAdminOnEmployeeAuth(req, res, next) {
  if (req.session && req.session.admin) {
    return next(new AppError('Sign out of the admin dashboard before using the employee portal.', 403));
  }

  return next();
}

module.exports = {
  requireEmployeeAuth,
  rejectAdminOnEmployeeAuth
};
