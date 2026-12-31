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
  {
    name: "BETTER_AUTH_URL",
    description:
      "Public URL of the web app, used for auth callbacks and links in email. Defaults to http://localhost:3000.",
    example: "http://localhost:3000",
    required: false,
  },
  {
    name: "RESEND_API_KEY",
    description:
      "Resend API key for transactional email. Without it, development writes messages to EMAIL_OUTBOX_DIR and production refuses to send.",
    example: "re_xxxxxxxxx",
    required: false,
  },
  {
    name: "EMAIL_FROM",
    description:
      "Verified sender for transactional email, for example Budgex <hello@yourdomain.com>.",
    example: "Budgex <hello@example.com>",
    required: false,
  },
  {
    name: "RESEND_WEBHOOK_SECRET",
    description:
      "Signing secret for the Resend webhook that records bounces and complaints.",
    example: "whsec_xxxxxxxxx",
    required: false,
  },
  {
    name: "EMAIL_OUTBOX_DIR",
    description:
      "Folder where development emails are written when RESEND_API_KEY is absent.",
    example: ".mail",
    required: false,
  },
]
