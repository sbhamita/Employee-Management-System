function passwordProblems(password) {
  const value = String(password || '');
  const problems = [];

  if (value.length < 10 || value.length > 200) {
    problems.push('Password must be between 10 and 200 characters');
  }

  if (!/[a-z]/.test(value)) {
    problems.push('Password must include a lowercase letter');
  }

  if (!/[A-Z]/.test(value)) {
    problems.push('Password must include an uppercase letter');
  }

  if (!/[0-9]/.test(value)) {
    problems.push('Password must include a number');
  }

  if (!/[^A-Za-z0-9]/.test(value)) {
    problems.push('Password must include a symbol');
  }

  return problems;
}

function assertStrongPassword(password) {
  const problems = passwordProblems(password);

  if (problems.length) {
    const error = new Error(problems[0]);
    error.statusCode = 422;
    error.isOperational = true;
    throw error;
  }
}

module.exports = {
  passwordProblems,
  assertStrongPassword
};
