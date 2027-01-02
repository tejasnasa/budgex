import { passkey } from "@better-auth/passkey"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { twoFactor } from "better-auth/plugins"

import { getDb } from "./db"
import {
  renderPasswordResetEmail,
  renderVerificationEmail,
  sendEmail,
} from "./email"
import { getEnv } from "./env"
import { provisionPersonalWorkspace } from "./services/workspaces"

function createAuth() {
  const env = getEnv()
  const baseURL = env.BETTER_AUTH_URL ?? "http://localhost:3000"

  return betterAuth({
    appName: "Budgex",
    secret: env.SESSION_SECRET,
    baseURL,
    trustedOrigins: [baseURL],
    database: prismaAdapter(getDb(), {
      provider: "postgresql",
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        const message = renderPasswordResetEmail(user.name, url)
        await sendEmail({ ...message, to: user.email })
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        const message = renderVerificationEmail(user.name, url)
        await sendEmail({ ...message, to: user.email })
      },
    },
    plugins: [
      twoFactor({
        issuer: "Budgex",
        accountLockout: {
          enabled: true,
          maxFailedAttempts: 10,
          durationSeconds: 900,
        },
      }),
      passkey({
        rpName: "Budgex",
        rpID: new URL(baseURL).hostname,
        origin: new URL(baseURL).origin,
      }),
    ],
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
        "/two-factor/verify-totp": { window: 60, max: 10 },
        "/two-factor/verify-backup-code": { window: 60, max: 10 },
        "/passkey/verify-authentication": { window: 60, max: 20 },
        "/passkey/verify-registration": { window: 60, max: 20 },
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            const db = getDb()
            try {
              await db.$transaction((tx) =>
                provisionPersonalWorkspace(tx, {
                  id: user.id,
                  name: user.name,
                })
              )
            } catch (error) {
              // Better Auth has already committed the user row. Remove it so a
              // failed setup leaves no account without a workspace.
              await db.user.delete({ where: { id: user.id } }).catch(() => {})
              throw error
            }
          },
        },
      },
    },
  })
}

export type Auth = ReturnType<typeof createAuth>

let cached: { key: string; instance: Auth } | undefined

export function getAuth(): Auth {
  const env = getEnv()
  const key = [
    env.DATABASE_URL,
    env.SESSION_SECRET,
    env.BETTER_AUTH_URL ?? "http://localhost:3000",
  ].join("|")
  if (!cached || cached.key !== key) {
    cached = { key, instance: createAuth() }
  }
  return cached.instance
}

export function resetAuthCache(): void {
  cached = undefined
}
