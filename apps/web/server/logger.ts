export type LogLevel = "debug" | "info" | "warn" | "error"

export type LogContext = Record<string, unknown>

export interface LogEntry {
  level: LogLevel
  time: string
  msg: string
  [key: string]: unknown
}

export type LogSink = (entry: LogEntry) => void

const REDACTED = "[REDACTED]"
const MAX_DEPTH = 6

const SENSITIVE_KEY =
  /pass(word|wd|code)?|token|secret|authorization|cookie|note|amount|email|api[-_]?key|credential/i

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key)
}

function isPlainObject(value: object): value is Record<string, unknown> {
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/**
 * Returns a copy of a value that is safe to log: sensitive keys are replaced
 * at any depth, errors become plain objects, and cycles are cut.
 */
export function redact(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
  depth = 0
): unknown {
  if (value === null || value === undefined) return value

  if (typeof value === "bigint") return value.toString()
  if (typeof value !== "object") return value

  if (value instanceof Date) return value.toISOString()

  if (seen.has(value)) return "[Circular]"
  seen.add(value)

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
      ...(value.cause !== undefined
        ? { cause: redact(value.cause, seen, depth + 1) }
        : {}),
    }
  }

  if (depth >= MAX_DEPTH) {
    return Array.isArray(value) ? "[Array]" : "[Object]"
  }

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, seen, depth + 1))
  }

  if (!isPlainObject(value)) {
    return String(value)
  }

  const output: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    output[key] = isSensitiveKey(key) ? REDACTED : redact(item, seen, depth + 1)
  }
  return output
}

function defaultSink(entry: LogEntry): void {
  const line = JSON.stringify(entry)

  if (entry.level === "error" || entry.level === "warn") {
    process.stderr.write(`${line}\n`)
  } else {
    process.stdout.write(`${line}\n`)
  }
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

export interface LoggerOptions {
  level?: LogLevel
  sink?: LogSink
  now?: () => Date
}

export interface Logger {
  debug(msg: string, context?: LogContext): void
  info(msg: string, context?: LogContext): void
  warn(msg: string, context?: LogContext): void
  error(msg: string, context?: LogContext): void
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const sink = options.sink ?? defaultSink
  const now = options.now ?? (() => new Date())
  const minimum = LEVEL_WEIGHT[options.level ?? "info"]

  function write(level: LogLevel, msg: string, context?: LogContext): void {
    if (LEVEL_WEIGHT[level] < minimum) return

    const entry: LogEntry = {
      level,
      time: now().toISOString(),
      msg,
    }

    if (context) {
      Object.assign(entry, redact(context))
    }

    sink(entry)
  }

  return {
    debug: (msg, context) => write("debug", msg, context),
    info: (msg, context) => write("info", msg, context),
    warn: (msg, context) => write("warn", msg, context),
    error: (msg, context) => write("error", msg, context),
  }
}

function resolveLogLevel(): LogLevel {
  const value = process.env.LOG_LEVEL
  if (
    value === "debug" ||
    value === "info" ||
    value === "warn" ||
    value === "error"
  ) {
    return value
  }
  return "info"
}

export const logger = createLogger({ level: resolveLogLevel() })
