import { transformProps } from "@puckeditor/core"
import { streamResponse } from "@tohuhono/utils"
import { mapConcurrent } from "@tohuhono/utils/map-concurrent"
import { createElement } from "react"

import { version } from "../../package.json" with { type: "json" }
import {
  type MigrationResult,
  type OberonAdapter,
  type OberonClientConfig,
  type OberonComponentRecord,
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
  ResponseError,
} from "../lib/dtd"
import { getSharedComponentLibrary } from "../lib/shared-components"
import { notImplemented } from "../lib/utils"
import { Render as BaseRender } from "../render"

type PropTransform = Parameters<typeof transformProps>[1]

const MAX_MIGRATION_CONCURRENCY = 10

const DEFAULT_PERMISSIONS: OberonPermissions = {
  unauthenticated: {
    pages: "read",
  },
  user: {
    site: "read",
    pages: "write",
    images: "write",
  },
  admin: {
    all: "write",
  },
}

const baseAdapter: OberonPluginAdapter = {
  getAuthDatabase: notImplemented("getAuthDatabase"),
  getAuthPlugins: notImplemented("getAuthPlugins"),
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
  sendVerificationRequest: notImplemented("sendVerificationRequest"),
  addImage: notImplemented("addImage"),
  addComponent: notImplemented("addComponent"),
  addUser: notImplemented("addUser"),
  changeRole: notImplemented("changeRole"),
  deleteImage: notImplemented("deleteImage"),
  deleteComponent: notImplemented("deleteComponent"),
  deleteKV: notImplemented("deleteKV"),
  deleteUser: notImplemented("deleteUser"),
  getAllImages: notImplemented("getAllImages"),
  listComponents: notImplemented("listComponents"),
  getAllUsers: notImplemented("getAllUsers"),
  getComponent: notImplemented("getComponent"),
  getKV: notImplemented("getKV"),
  getSite: notImplemented("getSite"),
  putKV: notImplemented("putKV"),
  updateComponent: notImplemented("updateComponent"),
  updateSite: notImplemented("updateSite"),
}

function composePluginHook<Key extends keyof OberonPluginAdapter>(
  plugins: ReturnType<OberonPlugin>[],
  getAdapter: () => OberonAdapter,
  key: Key,
) {
  return plugins.reduce<OberonPluginAdapter[Key]>((next, plugin) => {
    const hook = plugin.adapter?.[key]
    return hook ? hook({ getAdapter, next }) : next
  }, baseAdapter[key])
}

function composePluginAdapter(
  plugins: ReturnType<OberonPlugin>[],
  getAdapter: () => OberonAdapter,
): OberonPluginAdapter {
  return (Object.keys(baseAdapter) as Array<keyof OberonPluginAdapter>).reduce(
    (adapter, key) => ({
      ...adapter,
      [key]: composePluginHook(plugins, getAdapter, key),
    }),
    baseAdapter,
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

function getTransforms(
  currentTransformVersions: TransformVersions = {},
  { components }: OberonClientConfig,
) {
  const componentTransforms: PropTransform = {}
  const transformVersions: TransformVersions = {}

  for (const componentKey in components) {
    const transforms = components[componentKey]?.transforms || []
    const latestTransform = transforms.length
    const previousTransform = currentTransformVersions[componentKey] ?? latestTransform

    if (previousTransform < latestTransform) {
      componentTransforms[componentKey] = (props: Record<string, unknown>) =>
        transforms
          .slice(previousTransform)
          .reduce((accumulator, transform) => transform(accumulator), props)
    }

    transformVersions[componentKey] = latestTransform
  }

  return {
    components: transformVersions,
    transforms: Object.keys(componentTransforms).length ? componentTransforms : (false as const),
  }
}

async function applyTransform(
  key: string,
  transforms: PropTransform,
  getComponent: (key: string) => Promise<OberonComponentRecord | null>,
  updateComponent: OberonAdapter["updateComponent"],
): Promise<TransformResult> {
  try {
    const component = await getComponent(key)

    if (!component) {
      return {
        type: "transform",
        key,
        status: "success",
      }
    }

    await updateComponent({
      ...component,
      data: transformProps(component.data, transforms),
      updatedBy: "migration",
    })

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
    {},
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
      throw new ResponseError("You do not have permission to perform this action")
    }
  }

  const whoWill: OberonAdapter["whoWill"] = async ({ action, permission }) => {
    const user = await pluginAdapter.getCurrentUser()

    if (user && pluginAdapter.hasPermission({ user, action, permission })) {
      return user
    }
    throw new ResponseError("You do not have permission to perform this action")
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

  const getAllPaths = async () => {
    const result = await pluginAdapter.listComponents("page")
    return result.map((row) => ({
      path: row.key.split("/").slice(1),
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

  const addComponent: OberonAdapter["addComponent"] = (component) =>
    pluginAdapter.addComponent({ ...component, updatedAt: new Date() })

  const updateComponent: OberonAdapter["updateComponent"] = (component) =>
    pluginAdapter.updateComponent({ ...component, updatedAt: new Date() })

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
      const { transforms } = getTransforms(site?.components, config)

      if (!transforms) {
        return summary
      }

      const components = await listComponents()
      const results = mapConcurrent(
        components,
        ({ key }) =>
          applyTransform(
            key,
            transforms,
            (componentKey) => pluginAdapter.getComponent({ key: componentKey }),
            updateComponent,
          ),
        MAX_MIGRATION_CONCURRENCY,
      )

      for await (const result of results) {
        summary[result.status].push(result.key)
        yield result
      }

      await pluginAdapter.updateSite({
        version: config.version,
        components: getComponentTransformVersions(config),
        updatedAt: new Date(),
        updatedBy: user.email,
      })

      yield { ...summary, total: components.length }
    },
  )

  const finalAdapter: OberonAdapter = {
    ...pluginAdapter,
    addComponent,
    can,
    getAllImages,
    listComponents,
    getAllPaths,
    getAllUsers,
    getConfig,
    handleRequest,
    migrateData,
    updateComponent,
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
  const adapter = initAdapter(config)

  async function Render({ data }: { data: PageData }) {
    const sharedComponents = await getSharedComponentLibrary(adapter)
    return createElement(BaseRender, { data, config: config.client, sharedComponents })
  }

  return { adapter, Render }
}
