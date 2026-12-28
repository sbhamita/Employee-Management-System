export function apiError(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.message || fallback;
}

export function photoUrl(employee) {
  if (employee?.has_profile_image || employee?.profile_image) {
    return `/api/v1/employee/profile/photo?ts=${Date.now()}`;
  }
  return '/default-avatar.svg';
}
