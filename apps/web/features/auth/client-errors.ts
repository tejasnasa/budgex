const AUTH_ERROR_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Email or password is incorrect.",
  INVALID_EMAIL: "Enter a valid email address.",
  EMAIL_NOT_VERIFIED:
    "Verify your email before signing in. Check your inbox for the link.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters for your password.",
  PASSWORD_TOO_LONG: "That password is too long.",
  INVALID_TOKEN: "That link is invalid or has expired. Request a new one.",
  TOKEN_EXPIRED: "That link has expired. Request a new one.",
  USER_ALREADY_EXISTS:
    "An account with this email already exists. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "An account with this email already exists. Sign in instead.",
  TOO_MANY_REQUESTS: "Too many attempts. Wait a minute and try again.",
}

export function authErrorMessage(
  error: { code?: string; message?: string; status?: number } | null,
  fallback: string
): string {
  if (!error) return fallback
  if (error.code && AUTH_ERROR_MESSAGES[error.code]) {
    return AUTH_ERROR_MESSAGES[error.code]
  }
  if (error.status === 429) {
    return AUTH_ERROR_MESSAGES.TOO_MANY_REQUESTS!
  }
  return fallback
}
