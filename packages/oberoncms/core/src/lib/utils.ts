import {
  NotImplementedError,
  type ClientAction,
  type OberonDatabaseAdapter,
  type OberonDatabaseHooks,
} from "./dtd"

let lastTimestamp = 0
let sequence = 0

export function createTimeOrderedId() {
  const now = Date.now()
  if (now > lastTimestamp) {
    lastTimestamp = now
    sequence = 0
  } else {
    sequence += 1
    if (sequence > 0x0fff) {
      lastTimestamp += 1
      sequence = 0
    }
  }

  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)

  const timestamp = BigInt(lastTimestamp)
  bytes[0] = Number((timestamp >> 40n) & 0xffn)
  bytes[1] = Number((timestamp >> 32n) & 0xffn)
  bytes[2] = Number((timestamp >> 24n) & 0xffn)
  bytes[3] = Number((timestamp >> 16n) & 0xffn)
  bytes[4] = Number((timestamp >> 8n) & 0xffn)
  bytes[5] = Number(timestamp & 0xffn)
  bytes[6] = 0x70 | ((sequence >> 8) & 0x0f)
  bytes[7] = sequence & 0xff
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f)

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export async function componentTag(key: string) {
  return `oberon-component-${await sha256Hex(key)}`
}

export async function pathTag(path: string) {
  return `oberon-path-${await sha256Hex(path)}`
}

export function getTitle(action: ClientAction, slug?: string) {
  switch (action) {
    case "edit":
      return `Editing: ${slug}`
    case "preview":
      return `Previewing: ${slug}`
    case "images":
      return "Manage Images"
    case "users":
      return "Manage Users"
    case "pages":
      return "Manage Pages"
    case "library":
      return "Shared components"
    case "releases":
      return "Releases"
    case "site":
    default:
      return "Oberon CMS"
  }
}

export const parseClientAction = (action: unknown): ClientAction | undefined => {
  switch (action) {
    case "edit":
    case "images":
    case "login":
    case "library":
    case "pages":
    case "preview":
    case "releases":
    case "site":
    case "users":
      return action
    default:
      return undefined
  }
}

export const resolveSlug = (path: string | string[] = "") => {
  const slug = typeof path === "string" ? path : path.join("/")
  return slug.startsWith("/") ? slug : `/${slug}`
}

const resolveDevEnv = (value?: string) => {
  switch (value) {
    case "true":
      return true
    case "false":
      return false
    default:
      return !process.env.CI && (!process.env.NODE_ENV || process.env.NODE_ENV === "development")
  }
}

export const USE_DEVELOPMENT_DATABASE_PLUGIN = resolveDevEnv(process.env.USE_DEVELOPMENT_DATABASE)

export const USE_DEVELOPMENT_SEND_PLUGIN = resolveDevEnv(process.env.USE_DEVELOPMENT_SEND)

export function notImplemented(action: string) {
  return (): never => {
    throw new NotImplementedError(
      `No oberon plugin provided for ${action} action, please check your oberon adapter configuration.`,
    )
  }
}

export function parsePagePath(value: string) {
  if (!value) {
    return ""
  }

  return (value.charAt(0) === "/" ? value : "/" + value).replace(" ", "_")
}

export function getPublicationStatusLabel({
  publishedRevisionId,
  latestRevisionId,
}: {
  publishedRevisionId: string | null
  latestRevisionId: string
}) {
  if (!publishedRevisionId) {
    return "Unpublished"
  }
  return publishedRevisionId === latestRevisionId ? "Published" : "Published (edited)"
}

export function previewUrl({
  path,
  revisionId,
  releaseId,
}: {
  path?: string
  revisionId?: string
  releaseId?: string
}) {
  const normalizedPath = !path || path === "/" ? "" : path.startsWith("/") ? path : `/${path}`
  const base = `/cms/preview${normalizedPath}`
  const params = new URLSearchParams()
  if (releaseId) {
    params.set("release", releaseId)
  } else if (revisionId) {
    params.set("revision", revisionId)
  }
  const query = params.toString()
  return query ? `${base}?${query}` : base
}

export function isValidKey<TObj extends object>(key: PropertyKey, obj: TObj): key is keyof TObj {
  return key in obj
}

export function toDatabaseHooks(adapter: OberonDatabaseAdapter): OberonDatabaseHooks {
  return {
    getAuthDatabase: () => adapter.getAuthDatabase,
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
  }
}
