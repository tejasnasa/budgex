import { logger } from "./logger"

export interface ErrorReporter {
  capture(error: unknown, context?: Record<string, unknown>): void
}

const defaultReporter: ErrorReporter = {
  capture(error, context = {}) {
    logger.error("Unhandled error", { ...context, error })
  },
}

let activeReporter: ErrorReporter = defaultReporter

/** Replaces the error reporter, for example with a hosted service once one is chosen. */
export function setErrorReporter(reporter: ErrorReporter): void {
  activeReporter = reporter
}

export function resetErrorReporter(): void {
  activeReporter = defaultReporter
}

export function reportError(
  error: unknown,
  context?: Record<string, unknown>
): void {
  activeReporter.capture(error, context)
}
