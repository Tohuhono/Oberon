import { transformProps } from "@puckeditor/core"
import { streamResponse } from "@tohuhono/utils"
import { mapConcurrent } from "@tohuhono/utils/map-concurrent"
import { createElement } from "react"
import { z } from "zod"

import { version } from "../../package.json" with { type: "json" }
import {
  type MigrationResult,
  type OberonAdapter,
  type OberonClientConfig,
  type OberonConfig,
  type OberonHandler,
  type OberonPermissions,
  type OberonPlugin,
  type OberonPluginAdapter,
  type OberonPluginPhase,
  type OberonUser,
  type PageData,
  type PluginVersion,
  type TransformResult,
  type TransformVersions,
  NotImplementedError,
  PermissionError,
  ResponseError,
} from "../lib/dtd"
import {
  createReleasePreviewHandler,
  getActivePreviewRelease,
  getReleasePreviewSharedComponents,
  readReleasePreviewCookie,
} from "../lib/releases"
import { getSharedComponentLibrary } from "../lib/shared-components"
import { createTimeOrderedId, notImplemented } from "../lib/utils"
import { Render as BaseRender } from "../render"
import { createRpcHandler } from "./rpc"

type PropTransform = Parameters<typeof transformProps>[1]

const MAX_MIGRATION_CONCURRENCY = 10
const MIGRATION_HISTORY_NAMESPACE = "oberon"
const MIGRATION_HISTORY_KEY = "migration-history"

const MigrationHistoryEntrySchema = z.object({
  migratedAt: z.string(),
  from: z.record(z.string(), z.number()),
  to: z.record(z.string(), z.number()),
})

const MigrationHistorySchema = z.array(MigrationHistoryEntrySchema)

const DEFAULT_PERMISSIONS: OberonPermissions = {
  unauthenticated: {
    pages: "read",
  },
  user: {
    site: "read",
    pages: "write",
    components: "write",
    releases: "write",
    images: "write",
  },
  admin: {
    all: "write",
  },
}

const baseAdapter: OberonPluginAdapter = {
  getAuthDatabase: notImplemented("getAuthDatabase"),
  getAuthPlugins: () => [],
  getCurrentUser: notImplemented("getCurrentUser"),
  hasPermission: ({ user, action, permission }) => {
    const role = user?.role || ("unauthenticated" as const)

    if (role === "admin") {
      return true
    }

    const rolePermissions = DEFAULT_PERMISSIONS[role]
    return !!(
      rolePermissions &&
      rolePermissions[action] &&
      (rolePermissions[action] === permission ||
        rolePermissions[action] === "write" ||
        rolePermissions.all === permission ||
        rolePermissions.all === "write")
    )
  },
  signIn: notImplemented("signIn"),
  signOut: notImplemented("signOut"),
  redirect: notImplemented("redirect"),
  notFound: notImplemented("notFound"),
  getRequestHeaders: notImplemented("getRequestHeaders"),
  getPreview: async () => null,
  setPreview: async () => {},
  sendVerificationRequest: notImplemented("sendVerificationRequest"),
  getPageByPath: notImplemented("getPageByPath"),
  listPages: notImplemented("listPages"),
  renamePage: notImplemented("renamePage"),
  createComponent: notImplemented("createComponent"),
  getComponent: notImplemented("getComponent"),
  getPublishedComponent: notImplemented("getPublishedComponent"),
  listComponents: notImplemented("listComponents"),
  saveRevision: notImplemented("saveRevision"),
  publishComponent: notImplemented("publishComponent"),
  unpublishComponent: notImplemented("unpublishComponent"),
  deleteComponent: notImplemented("deleteComponent"),
  getRevision: notImplemented("getRevision"),
  listRevisions: notImplemented("listRevisions"),
  createRelease: notImplemented("createRelease"),
  getRelease: notImplemented("getRelease"),
  listReleases: notImplemented("listReleases"),
  updateRelease: notImplemented("updateRelease"),
  deleteRelease: notImplemented("deleteRelease"),
  publishRelease: notImplemented("publishRelease"),
  addImage: notImplemented("addImage"),
  addUser: notImplemented("addUser"),
  changeRole: notImplemented("changeRole"),
  deleteImage: notImplemented("deleteImage"),
  deleteKV: notImplemented("deleteKV"),
  deleteUser: notImplemented("deleteUser"),
  getAllImages: notImplemented("getAllImages"),
  getAllUsers: notImplemented("getAllUsers"),
  getKV: notImplemented("getKV"),
  getSite: notImplemented("getSite"),
  putKV: notImplemented("putKV"),
  updateSite: notImplemented("updateSite"),
}

function composePluginHook<Key extends keyof OberonPluginAdapter>(
  plugins: ReturnType<OberonPlugin>[],
  getAdapter: () => OberonAdapter,
  key: Key,
  initial: OberonPluginAdapter[Key],
) {
  return plugins.reduce<OberonPluginAdapter[Key]>((next, plugin) => {
    const hook = plugin.adapter?.[key]
    return hook ? hook({ getAdapter, next }) : next
  }, initial)
}

function composePluginAdapter(
  plugins: ReturnType<OberonPlugin>[],
  getAdapter: () => OberonAdapter,
): OberonPluginAdapter {
  const runtimeBaseAdapter: OberonPluginAdapter = {
    ...baseAdapter,
    getPreview: async () => {
      try {
        return readReleasePreviewCookie(await getAdapter().getRequestHeaders())
      } catch (error) {
        if (error instanceof NotImplementedError) {
          return null
        }
        throw error
      }
    },
  }
  return (Object.keys(runtimeBaseAdapter) as Array<keyof OberonPluginAdapter>).reduce(
    (adapter, key) => ({
      ...adapter,
      [key]: composePluginHook(plugins, getAdapter, key, runtimeBaseAdapter[key]),
    }),
    runtimeBaseAdapter,
  )
}

function sortComponents(a: { key: string }, b: { key: string }) {
  if (a.key < b.key) {
    return -1
  }
  if (a.key > b.key) {
    return 1
  }
  return 0
}

export function getComponentTransformVersions({ components }: OberonClientConfig) {
  const versions: Record<string, number> = {}

  for (const key in components) {
    versions[key] = (components[key]?.transforms || []).length
  }

  return versions
}

function getTransformsInRange(
  fromVersions: TransformVersions,
  toVersions: TransformVersions,
  { components }: OberonClientConfig,
) {
  const componentTransforms: PropTransform = {}

  for (const componentKey in components) {
    const transforms = components[componentKey]?.transforms || []
    const targetVersion = Math.min(toVersions[componentKey] ?? 0, transforms.length)
    const startVersion = Math.min(fromVersions[componentKey] ?? targetVersion, targetVersion)

    if (startVersion < targetVersion) {
      componentTransforms[componentKey] = (props: Record<string, unknown>) =>
        transforms
          .slice(startVersion, targetVersion)
          .reduce((accumulator, transform) => transform(accumulator), props)
    }
  }

  return Object.keys(componentTransforms).length ? componentTransforms : (false as const)
}

function getTransforms(
  currentTransformVersions: TransformVersions = {},
  config: OberonClientConfig,
) {
  const fromVersions: TransformVersions = {}
  const toVersions: TransformVersions = {}

  for (const componentKey in config.components) {
    const latestTransform = (config.components[componentKey]?.transforms || []).length
    fromVersions[componentKey] = currentTransformVersions[componentKey] ?? latestTransform
    toVersions[componentKey] = latestTransform
  }

  return {
    from: fromVersions,
    components: toVersions,
    transforms: getTransformsInRange(fromVersions, toVersions, config),
  }
}

async function readMigrationHistory(adapter: Pick<OberonPluginAdapter, "getKV">) {
  try {
    const raw = await adapter.getKV({
      namespace: MIGRATION_HISTORY_NAMESPACE,
      key: MIGRATION_HISTORY_KEY,
    })
    if (raw === null) return []
    const parsed = MigrationHistorySchema.safeParse(raw)
    return parsed.success ? parsed.data : []
  } catch (error) {
    if (error instanceof NotImplementedError) {
      return null
    }
    throw error
  }
}

async function recordMigrationHistory(
  adapter: Pick<OberonPluginAdapter, "getKV" | "putKV">,
  entry: z.infer<typeof MigrationHistoryEntrySchema>,
) {
  const existing = await readMigrationHistory(adapter)
  if (!existing) return
  try {
    await adapter.putKV({
      namespace: MIGRATION_HISTORY_NAMESPACE,
      key: MIGRATION_HISTORY_KEY,
      value: [...existing, entry],
    })
  } catch (error) {
    if (error instanceof NotImplementedError) {
      return
    }
    throw error
  }
}

function resolveRestoreFromVersions(
  historicalCreatedAt: Date,
  site: { components: TransformVersions; updatedAt: Date },
  history: Array<z.infer<typeof MigrationHistoryEntrySchema>> | null,
  config: OberonClientConfig,
): TransformVersions | null {
  if (!history || history.length === 0) {
    if (historicalCreatedAt >= site.updatedAt) return null
    return Object.fromEntries(Object.keys(site.components).map((key) => [key, 0]))
  }

  const subsequentMigrations = history.filter(
    (entry) => new Date(entry.migratedAt) > historicalCreatedAt,
  )
  if (subsequentMigrations.length === 0) return null

  const fromVersions: TransformVersions = {}
  for (const key in config.components) {
    const firstEntry = subsequentMigrations.find((entry) => key in entry.from)
    const fromVersion = firstEntry?.from[key]
    if (fromVersion !== undefined) {
      fromVersions[key] = fromVersion
    }
  }
  return fromVersions
}

async function applyTransform(
  key: string,
  transforms: PropTransform,
  adapter: Pick<
    OberonPluginAdapter,
    "getComponent" | "getRevision" | "saveRevision" | "publishComponent"
  >,
): Promise<TransformResult> {
  try {
    const component = await adapter.getComponent({ key })

    if (!component) {
      return {
        type: "transform",
        key,
        status: "success",
      }
    }

    const hasSeparateLatest =
      !component.publishedRevisionId || component.latestRevisionId !== component.publishedRevisionId

    const latestRevision = hasSeparateLatest
      ? await adapter.getRevision({
          componentKey: component.key,
          revisionId: component.latestRevisionId,
        })
      : null

    if (component.publishedRevisionId && component.publishedData) {
      const migratedPublishedData = transformProps(component.publishedData, transforms)
      const now = new Date()
      const publishedRevision = await adapter.saveRevision({
        componentKey: component.key,
        revisionId: createTimeOrderedId(),
        data: migratedPublishedData,
        createdAt: now,
        createdBy: "migration",
      })
      await adapter.publishComponent({
        key: component.key,
        revisionId: publishedRevision.revisionId,
        publishedAt: now,
        publishedBy: "migration",
      })
    }

    if (latestRevision) {
      const migratedLatestData = transformProps(latestRevision.data, transforms)
      await adapter.saveRevision({
        componentKey: component.key,
        revisionId: createTimeOrderedId(),
        data: migratedLatestData,
        createdAt: new Date(),
        createdBy: "migration",
      })
    }

    return {
      type: "transform",
      key,
      status: "success",
    }
  } catch (error) {
    console.error(error)
    return {
      type: "transform",
      key,
      status: "error",
    }
  }
}

export function composeAdapter(
  { client: config, plugins = [] }: OberonConfig,
  phase: OberonPluginPhase,
) {
  const state: { adapter?: OberonAdapter } = {}
  const getAdapter = () => {
    if (!state.adapter) {
      throw new Error("Adapter used before initialization")
    }
    return state.adapter
  }

  const definitions = plugins.map((plugin) => plugin({ getAdapter, phase }))
  const enabledPlugins = definitions.filter(({ disabled }) => !disabled)
  const pluginAdapter = composePluginAdapter(enabledPlugins, getAdapter)
  const handlers = enabledPlugins.reduce<Record<string, (adapter: OberonAdapter) => OberonHandler>>(
    (accumulator, plugin) => ({
      ...accumulator,
      ...(phase === "runtime" ? plugin.handlers : {}),
    }),
    phase === "runtime"
      ? { "release-preview": createReleasePreviewHandler, rpc: createRpcHandler }
      : {},
  )
  const versions: PluginVersion[] = definitions.map(
    ({ name, disabled, version: pluginVersion }) => ({
      name,
      disabled,
      version: pluginVersion || "",
    }),
  )

  const can: OberonAdapter["can"] = async ({ action, permission = "read" }) => {
    if (pluginAdapter.hasPermission({ action, permission })) {
      return true
    }

    const user = await pluginAdapter.getCurrentUser()

    return pluginAdapter.hasPermission({ user, action, permission })
  }

  const will: OberonAdapter["will"] = async (data) => {
    if (!(await can(data))) {
      throw new PermissionError("You do not have permission to perform this action")
    }
  }

  const whoWill: OberonAdapter["whoWill"] = async ({ action, permission }) => {
    const user = await pluginAdapter.getCurrentUser()

    if (user && pluginAdapter.hasPermission({ user, action, permission })) {
      return user
    }
    throw new PermissionError("You do not have permission to perform this action")
  }

  let compiledHandlers: Record<string, OberonHandler> | undefined
  const handleRequest: OberonAdapter["handleRequest"] = async (request, { method, path = [] }) => {
    const action = typeof path === "string" ? path.split("/")[0] : path[0]

    if (!action) {
      return Response.json({}, { status: 404 })
    }

    compiledHandlers ??= Object.entries(handlers).reduce<Record<string, OberonHandler>>(
      (accumulator, [key, createHandler]) => {
        accumulator[key] = createHandler(getAdapter())
        return accumulator
      },
      {},
    )

    const handler = compiledHandlers[action]?.[method]

    if (!handler) {
      return Response.json({}, { status: 405 })
    }

    return handler(request)
  }

  const listComponents: OberonAdapter["listComponents"] = async (type) => {
    const result = await pluginAdapter.listComponents(type)
    return result.sort(sortComponents)
  }

  const listPages: OberonAdapter["listPages"] = async () => {
    const result = await pluginAdapter.listPages()
    return result.toSorted((a, b) => a.path.localeCompare(b.path))
  }

  const getAllPaths = async () => {
    const [allPages, pageComponents] = await Promise.all([
      listPages(),
      pluginAdapter.listComponents("page"),
    ])
    const publishedKeys = new Set(
      pageComponents
        .filter((component) => component.publishedRevisionId !== null)
        .map((component) => component.key),
    )
    return allPages
      .filter((page) => publishedKeys.has(page.componentKey))
      .map((row) => ({
        path: row.path.split("/").slice(1),
      }))
  }

  const getAllUsers = async () => {
    const allUsers = await pluginAdapter.getAllUsers()
    return allUsers || []
  }

  const getAllImages = async () => {
    const allImages = await pluginAdapter.getAllImages()
    return allImages || []
  }

  const getConfig = async () => {
    const site = await pluginAdapter.getSite()
    const { components, transforms } = getTransforms(site?.components, config)

    return {
      version,
      plugins: versions,
      components,
      pendingMigrations: transforms && Object.keys(transforms),
    }
  }

  const migrateData = streamResponse<TransformResult | MigrationResult, [OberonUser]>(
    async function* (user: OberonUser) {
      const summary: MigrationResult = {
        type: "summary",
        error: [],
        success: [],
        total: 0,
      }

      const site = await pluginAdapter.getSite()
      const { from, components: nextVersions, transforms } = getTransforms(site?.components, config)

      if (!transforms) {
        yield summary
        return
      }

      const migrationStartedAt = new Date()
      const components = await listComponents()
      const results = mapConcurrent(
        components,
        ({ key }) => applyTransform(key, transforms, pluginAdapter),
        MAX_MIGRATION_CONCURRENCY,
      )

      for await (const result of results) {
        summary[result.status].push(result.key)
        yield result
      }

      await recordMigrationHistory(pluginAdapter, {
        migratedAt: migrationStartedAt.toISOString(),
        from,
        to: nextVersions,
      })

      await pluginAdapter.updateSite({
        version: config.version,
        components: nextVersions,
        updatedAt: new Date(),
        updatedBy: user.email,
      })

      yield { ...summary, total: components.length }
    },
  )

  const restoreRevision: OberonAdapter["restoreRevision"] = async ({
    componentKey,
    revisionId,
    createdBy,
  }) => {
    const historical = await pluginAdapter.getRevision({ componentKey, revisionId })
    if (!historical) {
      throw new ResponseError(`Revision not found: ${revisionId}`)
    }

    const site = await pluginAdapter.getSite()
    let data = historical.data

    if (site?.updatedAt) {
      const history = await readMigrationHistory(pluginAdapter)
      const fromVersions = resolveRestoreFromVersions(historical.createdAt, site, history, config)
      const transforms = fromVersions && getTransformsInRange(fromVersions, site.components, config)
      if (transforms) {
        data = transformProps(historical.data, transforms)
      }
    }

    return pluginAdapter.saveRevision({
      componentKey,
      revisionId: createTimeOrderedId(),
      data,
      createdAt: new Date(),
      createdBy,
    })
  }

  const finalAdapter: OberonAdapter = {
    ...pluginAdapter,
    can,
    getAllImages,
    listComponents,
    listPages,
    getAllPaths,
    getAllUsers,
    getConfig,
    handleRequest,
    migrateData,
    restoreRevision,
    will,
    whoWill,
  }
  state.adapter = finalAdapter

  return { adapter: finalAdapter, plugins: enabledPlugins }
}

export function initAdapter(config: OberonConfig) {
  console.info("Initialise Oberon adapter")
  return composeAdapter(config, "runtime").adapter
}

export function initOberon(config: OberonConfig) {
  console.info("Initialise Oberon adapter")
  const { adapter, plugins } = composeAdapter(config, "runtime")
  const renderProviders = plugins.flatMap((plugin) =>
    plugin.renderProvider ? [plugin.renderProvider] : [],
  )

  async function Render({ data }: { data: PageData }) {
    const previewRelease = await getActivePreviewRelease(adapter)
    const sharedComponents = previewRelease
      ? await getReleasePreviewSharedComponents(adapter, previewRelease)
      : await getSharedComponentLibrary(adapter)
    return createElement(BaseRender, {
      data,
      config: config.client,
      sharedComponents,
      previewRelease: previewRelease ? { title: previewRelease.title } : undefined,
      providers: renderProviders,
    })
  }

  return { adapter, Render }
}
