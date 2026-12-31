export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"

export interface ErrorBody {
  error: {
    code: ErrorCode
    message: string
    fields?: Record<string, string>
  }
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly fields?: Record<string, string>

  constructor(
    code: ErrorCode,
    status: number,
    message: string,
    fields?: Record<string, string>
  ) {
    super(message)
    this.name = "AppError"
    this.code = code
    this.status = status
    this.fields = fields
  }
}

export class ValidationError extends AppError {
  constructor(
    fields: Record<string, string>,
    message = "Please check the highlighted fields."
  ) {
    super("VALIDATION_ERROR", 400, message, fields)
    this.name = "ValidationError"
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Sign in to continue.") {
    super("UNAUTHORIZED", 401, message)
    this.name = "UnauthorizedError"
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to do that.") {
    super("FORBIDDEN", 403, message)
    this.name = "ForbiddenError"
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super("NOT_FOUND", 404, message)
    this.name = "NotFoundError"
  }
}

export class ConflictError extends AppError {
  constructor(message: string, fields?: Record<string, string>) {
    super("CONFLICT", 409, message, fields)
    this.name = "ConflictError"
  }
}

export function errorBody(error: AppError): ErrorBody {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.fields ? { fields: error.fields } : {}),
    },
  }
}

/** Converts any thrown value into the shared API error shape without leaking internals. */
export function toErrorResponse(error: unknown): {
  status: number
  body: ErrorBody
} {
  if (error instanceof AppError) {
    return { status: error.status, body: errorBody(error) }
  }

  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
      },
    },
  }
}
