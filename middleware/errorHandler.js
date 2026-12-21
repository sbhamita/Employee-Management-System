const AppError = require('../utils/AppError');
const { describeConnectionError } = require('../config/database');
const logger = require('../utils/logger');

function mapDatabaseError(error) {
  if (error.code === 'ER_DUP_ENTRY') {
    return new AppError('A record with this unique value already exists', 409);
  }

  if (error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_NO_REFERENCED_ROW') {
    return new AppError('A related record does not exist', 422);
  }

  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
    return new AppError('This record is still referenced by other data and cannot be deleted', 409);
  }

  if (
    error.code === 'ER_CHECK_CONSTRAINT_VIOLATED' ||
    error.code === 'ER_CONSTRAINT_FAILED' ||
    error.errno === 4025
  ) {
    return new AppError('The submitted values violate a database rule', 422);
  }

  if (
    error.code === 'ECONNREFUSED' ||
    error.code === 'ENOTFOUND' ||
    error.code === 'ETIMEDOUT' ||
    error.code === 'ECONNRESET' ||
    error.code === 'PROTOCOL_CONNECTION_LOST'
  ) {
    return new AppError(describeConnectionError(error), 500);
  }

  return null;
}

function errorHandler(err, req, res, next) {
  const mapped = err.isOperational ? null : mapDatabaseError(err);
  const error = mapped || err;
  const isProduction = process.env.NODE_ENV === 'production';
  let status = error.statusCode || error.status || 500;
  let message = error.message || 'Something went wrong.';

  if (!error.isOperational) {
    logger.error('Unhandled request error', {
      code: err.code || undefined,
      path: req.originalUrl
    });
    status = 500;
    message =
      isProduction || err.sql || err.sqlMessage
        ? 'Something went wrong. Please try again.'
        : message;
  } else if (status >= 500) {
    logger.error('Operational server error', {
      status,
      path: req.originalUrl
    });
  }

  const wantsJson =
    req.originalUrl.startsWith('/api/') ||
    req.originalUrl.startsWith('/admin/dashboard/') ||
    (req.headers.accept || '').includes('application/json');

  if (wantsJson) {
    const body = {
      success: false,
      message
    };

    body.errors = error.errors || [];

    return res.status(status).json(body);
  }

  return res.status(status).render('errors/500', {
    title: 'Server error',
    message: status >= 500 && isProduction ? 'Something went wrong. Please try again.' : message
  });
}

module.exports = errorHandler;
