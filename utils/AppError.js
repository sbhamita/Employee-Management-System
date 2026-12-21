class AppError extends Error {
  constructor(message, statusCode, errors) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.isOperational = true;
    this.errors = errors;
  }
}

module.exports = AppError;
