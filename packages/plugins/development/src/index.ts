import "server-cli-only"
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"

import {
  USE_DEVELOPMENT_DATABASE_PLUGIN,
  USE_DEVELOPMENT_SEND_PLUGIN,
  type OberonAuthHooks,
  type OberonDatabaseHooks,
  type OberonPlugin,
  type OberonSendHooks,
} from "@oberoncms/core"
import { getAdapter, migrate } from "@oberoncms/sqlite/adapter"

import { name, version } from "../package.json" with { type: "json" }
import { getClient, initialise } from "./db/client"

// oxlint-disable-next-line unicorn/prefer-import-meta-properties -- Bundled output does not preserve import.meta.dirname.
const migrationsFolder = resolve(dirname(fileURLToPath(import.meta.url)), "../src/db/migrations")

export const plugin: OberonPlugin = () => {
  const adapter = getAdapter(getClient)

  return {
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
      ...(USE_DEVELOPMENT_DATABASE_PLUGIN &&
        ({
          getAuthDatabase: () => adapter.getAuthDatabase,
          getAuthPlugins: () => adapter.getAuthPlugins,
          getPageByPath: () => adapter.getPageByPath,
          listPages: () => adapter.listPages,
          renamePage: () => adapter.renamePage,
          createComponent: () => adapter.createComponent,
          getComponent: () => adapter.getComponent,
          getPublishedComponent: () => adapter.getPublishedComponent,
          listComponents: () => adapter.listComponents,
          saveRevision: () => adapter.saveRevision,
          publishComponent: () => adapter.publishComponent,
          unpublishComponent: () => adapter.unpublishComponent,
          deleteComponent: () => adapter.deleteComponent,
          getRevision: () => adapter.getRevision,
          listRevisions: () => adapter.listRevisions,
          createRelease: () => adapter.createRelease,
          getRelease: () => adapter.getRelease,
          listReleases: () => adapter.listReleases,
          updateRelease: () => adapter.updateRelease,
          deleteRelease: () => adapter.deleteRelease,
          publishRelease: () => adapter.publishRelease,
          addImage: () => adapter.addImage,
          deleteImage: () => adapter.deleteImage,
          deleteKV: () => adapter.deleteKV,
          getAllImages: () => adapter.getAllImages,
          getKV: () => adapter.getKV,
          getSite: () => adapter.getSite,
          putKV: () => adapter.putKV,
          updateSite: () => adapter.updateSite,
          addUser: () => adapter.addUser,
          deleteUser: () => adapter.deleteUser,
          changeRole: () => adapter.changeRole,
          getAllUsers: () => adapter.getAllUsers,
        } satisfies OberonDatabaseHooks & OberonAuthHooks)),
    },
  }
}
