/**
 * Single source of truth for the environment variables the app needs.
 * The validated schema, `.env.example` and the docs are all built from this list.
 *
 * @typedef {{ name: string, description: string, example: string, required: boolean }} EnvVarSpec
 */

/** @type {readonly EnvVarSpec[]} */
export const envSpec = [
  {
    name: "DATABASE_URL",
    description:
      "PostgreSQL connection URL. Use the Docker Compose database locally, or the hosted database.",
    example: "postgresql://budgex:budgex@localhost:5432/budgex",
    required: true,
  },
  {
    name: "SESSION_SECRET",
    description:
      "Secret used to sign sessions. At least 32 characters. Generate one with: openssl rand -base64 32",
    example: "replace-with-a-random-string-of-at-least-32-characters",
    required: true,
  },
  {
    name: "LOG_LEVEL",
    description: "Minimum log level: debug, info, warn or error.",
    example: "info",
    required: false,
  },
]
