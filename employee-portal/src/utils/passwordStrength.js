export function passwordStrength(password) {
  const value = String(password || '');
  const checks = [
    value.length >= 10,
    /[a-z]/.test(value),
    /[A-Z]/.test(value),
    /[0-9]/.test(value),
    /[^A-Za-z0-9]/.test(value)
  ];
  const score = checks.filter(Boolean).length;

  if (!value) {
    return { score: 0, label: 'Enter a password', width: '0%' };
  }
  if (score <= 2) {
    return { score, label: 'Weak password', width: '35%' };
  }
  if (score <= 4) {
    return { score, label: 'Fair password', width: '70%' };
  }
  return { score, label: 'Strong password', width: '100%' };
}
