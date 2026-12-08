import "server-cli-only"
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"

import { USE_DEVELOPMENT_DATABASE_PLUGIN, type OberonDatabasePlugin } from "@oberoncms/core"
import { getAdapter, migrate } from "@oberoncms/sqlite/adapter"

import { name, version } from "../package.json" with { type: "json" }
import { getClient } from "./db/client"

// oxlint-disable-next-line unicorn/prefer-import-meta-properties -- Bundled output does not preserve import.meta.dirname.
const migrationsFolder = resolve(dirname(fileURLToPath(import.meta.url)), "../src/db/migrations")

export const plugin: OberonDatabasePlugin = () => ({
  name,
  version,
  disabled: USE_DEVELOPMENT_DATABASE_PLUGIN,
  bootstrap: async () => {
    console.log(`Migrating database`)

    const db = getClient()

    if (!db) {
      console.log("Prepare: No Database Connection Configured")
      return
    }

    await migrate(db, {
      migrationsFolder,
    })

    console.log(`Database migration complete`)
  },
  adapter: {
    getAuthDatabase: () => getAdapter(getClient).getAuthDatabase,
    getAuthPlugins: () => getAdapter(getClient).getAuthPlugins,
    getPageByPath: () => getAdapter(getClient).getPageByPath,
    listPages: () => getAdapter(getClient).listPages,
    renamePage: () => getAdapter(getClient).renamePage,
    createComponent: () => getAdapter(getClient).createComponent,
    getComponent: () => getAdapter(getClient).getComponent,
    getPublishedComponent: () => getAdapter(getClient).getPublishedComponent,
    listComponents: () => getAdapter(getClient).listComponents,
    saveRevision: () => getAdapter(getClient).saveRevision,
    publishComponent: () => getAdapter(getClient).publishComponent,
    unpublishComponent: () => getAdapter(getClient).unpublishComponent,
    deleteComponent: () => getAdapter(getClient).deleteComponent,
    getRevision: () => getAdapter(getClient).getRevision,
    listRevisions: () => getAdapter(getClient).listRevisions,
    createRelease: () => getAdapter(getClient).createRelease,
    getRelease: () => getAdapter(getClient).getRelease,
    listReleases: () => getAdapter(getClient).listReleases,
    updateRelease: () => getAdapter(getClient).updateRelease,
    deleteRelease: () => getAdapter(getClient).deleteRelease,
    publishRelease: () => getAdapter(getClient).publishRelease,
    addImage: () => getAdapter(getClient).addImage,
    deleteImage: () => getAdapter(getClient).deleteImage,
    deleteKV: () => getAdapter(getClient).deleteKV,
    getAllImages: () => getAdapter(getClient).getAllImages,
    getKV: () => getAdapter(getClient).getKV,
    getSite: () => getAdapter(getClient).getSite,
    putKV: () => getAdapter(getClient).putKV,
    updateSite: () => getAdapter(getClient).updateSite,
    addUser: () => getAdapter(getClient).addUser,
    deleteUser: () => getAdapter(getClient).deleteUser,
    changeRole: () => getAdapter(getClient).changeRole,
    getAllUsers: () => getAdapter(getClient).getAllUsers,
  },
})
