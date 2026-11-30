export function authErrorMessage(error, mode = 'signin') {
  if (error?.code === 'NETWORK_ERROR') {
    return 'GROVE could not reach the account service. Check that your backend is running and VITE_AUTH_API_URL points to its /api/auth endpoint.'
  }
  if (error?.code === 'TIMEOUT') {
    return 'The account service took too long to respond. Please try again.'
  }
  if (error?.code === 'INVALID_AUTH_RESPONSE') {
    return error.message
  }
  if (error?.status === 401 || error?.status === 403) {
    return mode === 'signup'
      ? error.message || 'GROVE could not create this account with those details.'
      : error.message || 'That email and password did not match. Check them and try again.'
  }
  if (error?.status === 404) {
    return 'The account route was not found. Check that VITE_AUTH_API_URL is the backend API root and that /auth routes are enabled.'
  }
  return error?.message || (mode === 'signup' ? 'We could not create your account. Please try again.' : 'We could not sign you in. Please try again.')
}
