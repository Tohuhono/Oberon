import type { BetterAuthOptions } from "better-auth"
import { betterAuth } from "better-auth/minimal"
import { emailOTP } from "better-auth/plugins/email-otp"

import { name, version } from "../../package.json" with { type: "json" }
import { type OberonPlugin, type OberonPluginAdapter } from "../lib/dtd"

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

const cmsAuthBasePath = "/cms/api/auth"
const baseURL =
  process.env.BASE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined)
const secret = process.env.AUTH_SECRET

const createAuth = (
  adapter: Pick<
    OberonPluginAdapter,
    "getAuthDatabase" | "getAuthPlugins" | "sendVerificationRequest"
  >,
) =>
  betterAuth({
    database: adapter.getAuthDatabase(),
    basePath: cmsAuthBasePath,
    baseURL,
    secret,
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 60 * 60,
      },
    },
    user: {
      additionalFields: {
        role: {
          type: "string" as const,
          required: true,
          input: false,
        },
      },
    },
    plugins: [
      emailOTP({
        disableSignUp: true,
        rateLimit: {
          window: 60,
          max: 10,
        },

        sendVerificationOTP: async ({ email, otp, type }, ctx) => {
          if (type !== "sign-in") {
            return
          }

          const loginUrl = new URL("/cms/login", ctx?.context.baseURL || "")
          loginUrl.searchParams.set("email", email)
          loginUrl.searchParams.set("token", otp)

          await adapter.sendVerificationRequest({
            email,
            token: otp,
            url: loginUrl.toString(),
          })
        },
      }),
      ...adapter.getAuthPlugins(),
    ],
  } satisfies BetterAuthOptions)

async function ensureMasterUser(adapter: OberonPluginAdapter) {
  const masterEmail = process.env.MASTER_EMAIL
  if (!masterEmail) {
    return
  }

  const normalizedMasterEmail = normalizeEmail(masterEmail)
  const users = await adapter.getAllUsers()
  const hasMasterUser = users.some((user) => normalizeEmail(user.email) === normalizedMasterEmail)

  if (!hasMasterUser) {
    await adapter.addUser({
      email: normalizedMasterEmail,
      role: "admin",
    })
  }
}

export const authPlugin: OberonPlugin = ({ getAdapter: getBootstrapAdapter }) => {
  let auth: ReturnType<typeof createAuth> | undefined
  const getAuth = (
    adapter: Pick<
      OberonPluginAdapter,
      "getAuthDatabase" | "getAuthPlugins" | "sendVerificationRequest"
    >,
  ) => (auth ??= createAuth(adapter))

  return {
    name: `${name}/auth`,
    version,
    handlers: {
      auth: (adapter) => {
        const handleAuthRequest = async (request: Request) => getAuth(adapter).handler(request)

        return {
          GET: handleAuthRequest,
          POST: handleAuthRequest,
          PATCH: handleAuthRequest,
          PUT: handleAuthRequest,
          DELETE: handleAuthRequest,
        }
      },
    },
    bootstrap: async () => {
      await ensureMasterUser(getBootstrapAdapter())
    },
    adapter: {
      getCurrentUser:
        ({ getAdapter }) =>
        async () => {
          const adapter = getAdapter()
          const headers = await adapter.getRequestHeaders()

          try {
            const session = await getAuth(adapter).api.getSession({
              headers,
            })

            if (!session?.user?.id || !session.user.email || !session.user.role) {
              return null
            }

            return {
              id: session.user.id,
              email: session.user.email,
              role: session.user.role,
            }
          } catch {
            return null
          }
        },
      signOut:
        ({ getAdapter }) =>
        async () => {
          const adapter = getAdapter()
          const headers = await adapter.getRequestHeaders()
          await getAuth(adapter).api.signOut({
            headers,
          })
        },
      signIn:
        ({ getAdapter }) =>
        async ({ email }) => {
          const adapter = getAdapter()
          const headers = await adapter.getRequestHeaders()
          await getAuth(adapter).api.sendVerificationOTP({
            body: { email, type: "sign-in" },
            headers,
          })
        },
    },
  }
}
