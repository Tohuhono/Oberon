import "server-cli-only"
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"

import {
  USE_DEVELOPMENT_DATABASE_PLUGIN,
  USE_DEVELOPMENT_SEND_PLUGIN,
  type OberonPlugin,
  type OberonSendHooks,
} from "@oberoncms/core"
import { getDatabaseAdapter, migrate } from "@oberoncms/sqlite/adapter"

import { name, version } from "../package.json" with { type: "json" }
import { getClient, initialise } from "./db/client"

// oxlint-disable-next-line unicorn/prefer-import-meta-properties -- Bundled output does not preserve import.meta.dirname.
const migrationsFolder = resolve(dirname(fileURLToPath(import.meta.url)), "../src/db/migrations")

export const plugin: OberonPlugin = () => ({
  name,
  version,
  disabled: !USE_DEVELOPMENT_SEND_PLUGIN && !USE_DEVELOPMENT_DATABASE_PLUGIN,
  bootstrap: async () => {
    if (USE_DEVELOPMENT_DATABASE_PLUGIN) {
      console.log(`Migrating database`)

      await initialise()

      const db = getClient()

      if (!db) {
        console.log("Prepare: No Database Connection Configured")
        return
      }

      await migrate(db, {
        migrationsFolder,
      })

      console.log(`Database migration complete`)
    }
  },
  adapter: {
    ...(USE_DEVELOPMENT_SEND_PLUGIN &&
      ({
        sendVerificationRequest:
          () =>
          async ({ email, url, token }) => {
            console.log(`sendVerificationRequest not sent in development`, {
              email,
              url,
              token,
            })
          },
      } satisfies OberonSendHooks)),
    ...(USE_DEVELOPMENT_DATABASE_PLUGIN && getDatabaseAdapter(getClient)),
  },
})
