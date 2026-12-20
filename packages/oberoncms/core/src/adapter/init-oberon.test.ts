import { describe, expect, fromPartial, it, vi } from "@dev/vitest"

import { bootstrapOberon, createActionHandler, initAdapter } from "../adapter"
import { defineConfig } from "../index"
import {
  INITIAL_DATA,
  NotImplementedError,
  ResponseError,
  type OberonImage,
  type MigrationResult,
  type OberonAdapter,
  type OberonClientConfig,
  type OberonComponentRecord,
  type OberonPlugin,
  type OberonRelease,
  type OberonRevision,
  type OberonSite,
  type OberonUser,
  type PageData,
  type TransformResult,
} from "../lib/dtd"
import { resolvePath } from "../lib/resolve-path"
import { createCmsClient } from "../lib/rpc-client"
import { getInitialData } from "./get-initial-data"

const rev1 = "01900000-0000-7000-8000-000000000001"

describe("adapter handlers", { tags: ["ai", "feature-runtime-composition"] }, () => {
  it("lazily initialises plugin handlers once with the final adapter", async () => {
    const get = vi.fn()
    const initHandler = vi.fn((finalAdapter) => ({
      GET: async () => {
        get()
        const value = await finalAdapter.getKV({ namespace: "test", key: "key" })
        return new Response(String(value))
      },
    }))

    const plugin: OberonPlugin = () => ({
      name: "test-plugin",
      adapter: {
        getKV: () => async () => "composed capability",
      },
      handlers: {
        test: initHandler,
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })
    expect(initHandler).not.toHaveBeenCalled()

    const firstResponse = await adapter.handleRequest(
      new Request("http://localhost/cms/api/test"),
      {
        method: "GET",
        path: ["test"],
      },
    )
    const secondResponse = await adapter.handleRequest(
      new Request("http://localhost/cms/api/test"),
      {
        method: "GET",
        path: ["test"],
      },
    )

    expect(initHandler).toHaveBeenCalledOnce()
    expect(initHandler).toHaveBeenCalledWith(adapter)
    await expect(firstResponse.text()).resolves.toBe("composed capability")
    await expect(secondResponse.text()).resolves.toBe("composed capability")
    expect(get).toHaveBeenCalledTimes(2)
  })

  it("authorizes client actions without restricting the programmatic adapter", async () => {
    const plugin: OberonPlugin = () => ({
      name: "database-plugin",
      adapter: {
        getCurrentUser: () => async () => null,
        getAllUsers: () => async () => [{ id: "user-1", email: "user@example.com", role: "user" }],
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })
    const actionHandler = createActionHandler(adapter)

    await expect(adapter.getAllUsers()).resolves.toHaveLength(1)
    await expect(actionHandler.users.list()).rejects.toThrow(
      "You do not have permission to perform this action",
    )
  })

  it("keeps Page, Component and Release permissions independent", async () => {
    const plugin: OberonPlugin = () => ({
      name: "granular-access",
      adapter: {
        getCurrentUser: () => async () => ({ id: "1", role: "user", email: "user@example.com" }),
        hasPermission:
          () =>
          ({ action, permission }) =>
            action === "pages" || (action === "components" && permission === "read"),
        listComponents: () => async () => [],
        listRevisions: () => async () => [],
        listReleases: () => async () => [],
      },
    })
    const actions = createActionHandler(
      initAdapter({
        client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
        plugins: [plugin],
      }),
    )
    const denied = "You do not have permission to perform this action"
    await expect(actions.components.list({ type: "shared" })).resolves.toEqual([])
    await expect(actions.revisions.list({ componentKey: "page-home" })).resolves.toEqual([])
    await expect(actions.components.delete({ key: "page-home" })).rejects.toThrow(denied)
    await expect(actions.releases.list()).rejects.toThrow(denied)
    await expect(actions.releases.create({ title: "Draft" })).rejects.toThrow(denied)
  })

  it("keeps Component metadata private while allowing public Page lookup", async () => {
    let user: OberonUser | null = null
    const plugin: OberonPlugin = () => ({
      name: "component-access",
      adapter: {
        getCurrentUser: () => async () => user,
        listComponents: () => async () => [],
        listPages: () => async () => [{ path: "/welcome", componentKey: "page-home" }],
        getComponent: () => async () => null,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })
    const client = createCmsClient("http://localhost/cms/api/rpc", (request) =>
      adapter.handleRequest(request, { method: "POST", path: "rpc/pages/list" }),
    )
    await expect(client.pages.list()).rejects.toMatchObject({
      status: 403,
      message: "You do not have permission to perform this action",
    })
    const actions = createActionHandler(adapter)
    const denied = "You do not have permission to perform this action"

    await expect(actions.pages.paths()).resolves.toEqual([])
    await expect(actions.components.list({ type: "page" })).rejects.toThrow(denied)
    await expect(actions.components.get({ key: "page-home" })).rejects.toThrow(denied)

    user = { id: "user-1", email: "user@example.com", role: "user" }
    await expect(client.pages.list()).resolves.toEqual([
      { path: "/welcome", componentKey: "page-home" },
    ])
    await expect(actions.components.list({ type: "page" })).resolves.toEqual([])
    await expect(actions.components.get({ key: "page-home" })).resolves.toBeNull()
  })

  it("rejects unauthorised, invalid and cross-site Page creation before writing", async () => {
    let user: OberonUser | null = null
    const createComponent = vi.fn<OberonAdapter["createComponent"]>()
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [
        () => ({
          name: "page-access",
          adapter: {
            getCurrentUser: () => async () => user,
            createComponent: () => createComponent,
          },
        }),
      ],
    })
    const url = "http://localhost/cms/api/rpc"
    let lastRequest: Request | undefined
    const client = createCmsClient(url, (request) => {
      lastRequest = request
      return adapter.handleRequest(request, { method: "POST", path: "rpc/pages/add" })
    })
    await expect(client.pages.add({ path: "/new" })).rejects.toMatchObject({
      status: 403,
      message: "You do not have permission to perform this action",
    })
    expect(lastRequest?.bodyUsed).toBe(false)
    user = { id: "user-1", email: "user@example.com", role: "user" }
    await expect(client.pages.add({ path: "/_shared/private" })).rejects.toMatchObject({
      status: 400,
    })
    const crossSite = createCmsClient(url, (request) => {
      const headers = new Headers({
        origin: "https://other.example",
        "content-type": "application/json",
      })
      return adapter.handleRequest(new Request(request, { headers }), {
        method: "POST",
        path: "rpc/pages/add",
      })
    })
    await expect(crossSite.pages.add({ path: "/new" })).rejects.toMatchObject({ status: 403 })
    expect(createComponent).not.toHaveBeenCalled()
  })

  it("routes unauthenticated public.signIn through the auth adapter", async () => {
    const signIn = vi.fn<OberonAdapter["signIn"]>(async () => {})
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [
        () => ({
          name: "custom-auth",
          adapter: {
            getCurrentUser: () => async () => null,
            signIn: () => signIn,
          },
        }),
      ],
    })
    const client = createCmsClient("http://localhost/cms/api/rpc", (request) =>
      adapter.handleRequest(request, { method: "POST", path: "rpc" }),
    )
    await expect(client.public.signIn({ email: "user@example.com" })).resolves.toBeUndefined()
    expect(signIn).toHaveBeenCalledExactlyOnceWith({ email: "user@example.com" })
  })

  it("preserves Image metadata and maps only expected errors through the mounted Handler", async () => {
    const images: OberonImage[] = []
    const user = { id: "editor", email: "editor@example.com", role: "admin" }
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [
        () => ({
          name: "image-storage",
          adapter: {
            getCurrentUser: () => async () => user,
            addImage: () => async (image) => {
              images.push(image)
            },
            getAllImages: () => async () => images,
            deleteImage:
              () =>
              async ({ key }) => {
                if (key === "protected") throw new ResponseError("Image in use")
                throw new Error("private database details")
              },
          },
        }),
      ],
    })
    const client = createCmsClient("http://localhost/cms/api/rpc", (request) =>
      adapter.handleRequest(request, { method: "POST", path: "rpc" }),
    )
    const image = await client.images.add({
      key: "image",
      url: "/images/a.webp",
      alt: "$1 <b>“hello”</b> 🥐",
      size: 42,
      width: 4,
      height: 2,
    })
    expect(image.updatedBy).toBe(user.email)
    expect(image.updatedAt).toBeInstanceOf(Date)
    expect(image.alt).toBe("$1 <b>“hello”</b> 🥐")
    await expect(client.images.list()).resolves.toEqual([image])
    await expect(client.images.delete({ key: "protected" })).rejects.toMatchObject({
      status: 400,
      message: "Image in use",
    })
    await expect(client.images.delete({ key: "other" })).rejects.toMatchObject({
      status: 500,
      message: expect.not.stringContaining("private database details"),
    })
    const response = await adapter.handleRequest(
      new Request("http://localhost/cms/api/rpc/images/delete"),
      { method: "GET", path: "rpc" },
    )
    expect(response.status).toBe(405)
  })
  it("stages and unstages component revisions on the server without clobbering other entries", async () => {
    const now = new Date("2026-04-12T10:00:00.000Z")
    const user = { id: "user-1", email: "editor@example.com", role: "user" as const }
    const savedRevisions: Array<{ componentKey: string; revisionId: string; data: PageData }> = []
    let release: OberonRelease = {
      id: "rel-1",
      title: "Launch",
      status: "open",
      previewSecret: null,
      entries: {
        "other-page": { publication: { action: "publish", revisionId: "rev-other" } },
      },
      createdAt: now,
      createdBy: user.email,
      updatedAt: now,
      updatedBy: user.email,
      publishedAt: null,
      publishedBy: null,
    }
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [
        () => ({
          name: "release-stage-test",
          adapter: {
            getCurrentUser: () => async () => user,
            getRelease:
              () =>
              async ({ id }) =>
                id === release.id ? release : null,
            saveRevision: () => async (input) => {
              savedRevisions.push(input)
              return input
            },
            updateRelease: () => async (input) => {
              release = {
                ...release,
                title: input.title ?? release.title,
                entries: input.entries ?? release.entries,
                updatedAt: input.updatedAt,
                updatedBy: input.updatedBy,
              }
              return release
            },
          },
        }),
      ],
    })
    const client = createCmsClient("http://localhost/cms/api/rpc", (request) =>
      adapter.handleRequest(request, { method: "POST", path: "rpc" }),
    )
    const nextData: PageData = { content: [], root: { props: { title: "Staged" } } }

    const staged = await client.releases.stage({
      id: "rel-1",
      componentKey: "page-1",
      data: nextData,
    })

    expect(savedRevisions).toHaveLength(1)
    expect(staged.entries).toEqual({
      "other-page": { publication: { action: "publish", revisionId: "rev-other" } },
      "page-1": {
        publication: { action: "publish", revisionId: savedRevisions[0]?.revisionId },
      },
    })

    const unstaged = await client.releases.unstage({ id: "rel-1", componentKey: "page-1" })
    expect(unstaged.entries).toEqual({
      "other-page": { publication: { action: "publish", revisionId: "rev-other" } },
    })
  })

  it("exposes missing routing capabilities as NotImplementedError adapter methods", () => {
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [],
    })

    expect(() => adapter.redirect({ href: "/cms/pages" })).toThrow(NotImplementedError)
    expect(() => adapter.notFound()).toThrow(NotImplementedError)
  })

  it.each(["/", "/guides/start"])("resolves published Page data for %s", async (path) => {
    const page = getInitialData()
    const getPageByPath = vi.fn(async () => ({ path, componentKey: page.key }))
    const getPublishedComponent = vi.fn(async () => ({
      key: page.key,
      type: "page" as const,
      publishedRevisionId: rev1,
      publishedData: page.data,
      publishedAt: page.updatedAt,
      publishedBy: page.updatedBy,
    }))
    const plugin: OberonPlugin = () => ({
      name: "page-resolution",
      adapter: {
        getPageByPath: () => getPageByPath,
        getPublishedComponent: () => getPublishedComponent,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(resolvePath(adapter, path)).resolves.toEqual({
      path,
      data: page.data,
    })
    expect(getPageByPath).toHaveBeenCalledExactlyOnceWith({ path })
    expect(getPublishedComponent).toHaveBeenCalledExactlyOnceWith({ key: page.key })
  })

  it("routes a missing or unpublished Page through the routing adapter", async () => {
    const missing = new Error("not-found")
    const notFound = vi.fn((): never => {
      throw missing
    })
    const plugin: OberonPlugin = () => ({
      name: "missing-page",
      adapter: {
        getPageByPath: () => async () => null,
        notFound: () => notFound,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(resolvePath(adapter, "/missing")).rejects.toBe(missing)
    expect(notFound).toHaveBeenCalledOnce()
  })

  it("checks Page permission before path resolution reads data", async () => {
    const getPageByPath = vi.fn(async () => ({ path: "/private", componentKey: "page-private" }))
    const plugin: OberonPlugin = () => ({
      name: "private-pages",
      adapter: {
        hasPermission: () => () => false,
        getCurrentUser: () => async () => null,
        getPageByPath: () => getPageByPath,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(resolvePath(adapter, "/private")).rejects.toThrow(
      "You do not have permission to perform this action",
    )
    expect(getPageByPath).not.toHaveBeenCalled()
  })
})

describe("phase-aware plugin composition", { tags: ["ai", "feature-runtime-composition"] }, () => {
  it("passes runtime and bootstrap phase context to plugins", async () => {
    const phases: string[] = []
    const now = new Date()

    const plugin: OberonPlugin = ({ phase }) => {
      phases.push(phase)

      return {
        name: "phase-aware-plugin",
        adapter:
          phase === "runtime"
            ? {
                listComponents: () => async (type) =>
                  type === "page"
                    ? [
                        {
                          key: "page-runtime",
                          type: "page",
                          latestRevisionId: rev1,
                          publishedRevisionId: rev1,
                          updatedAt: now,
                          updatedBy: "system",
                          publishedAt: now,
                          publishedBy: "system",
                        },
                      ]
                    : [],
              }
            : {
                listPages: () => async () => [],
                getSite: () => async () => undefined,
                createComponent: () => async (input) => ({
                  key: input.key,
                  type: input.type,
                  latestRevisionId: input.revisionId,
                  publishedRevisionId: input.publish ? input.revisionId : null,
                  publishedData: input.publish ? input.data : null,
                  updatedAt: input.createdAt,
                  updatedBy: input.createdBy,
                  publishedAt: input.publish ? input.createdAt : null,
                  publishedBy: input.publish ? input.createdBy : null,
                }),
                updateSite: () => async () => {},
              },
      }
    }

    const config = defineConfig({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    const adapter = initAdapter(config)
    await bootstrapOberon(config)

    await expect(adapter.listComponents("page")).resolves.toEqual([
      {
        key: "page-runtime",
        type: "page",
        latestRevisionId: rev1,
        publishedRevisionId: rev1,
        updatedAt: now,
        updatedBy: "system",
        publishedAt: now,
        publishedBy: "system",
      },
    ])
    expect(phases).toEqual(["runtime", "bootstrap"])
  })

  it("runs bootstrap hooks sequentially before welcome page initialisation as Published", async () => {
    const events: string[] = []

    const firstPlugin: OberonPlugin = ({ getAdapter }) => ({
      name: "first-plugin",
      adapter: {
        listPages: () => async () => [],
        getSite: () => async () => undefined,
        createComponent: () => async (input) => {
          events.push(`${input.path}:${input.publish ? "published" : "unpublished"}`)
          return {
            key: input.key,
            type: input.type,
            latestRevisionId: input.revisionId,
            publishedRevisionId: input.publish ? input.revisionId : null,
            publishedData: input.publish ? input.data : null,
            updatedAt: input.createdAt,
            updatedBy: input.createdBy,
            publishedAt: input.publish ? input.createdAt : null,
            publishedBy: input.publish ? input.createdBy : null,
          }
        },
        updateSite: () => async () => {
          events.push("site")
        },
      },
      bootstrap: async () => {
        events.push(typeof getAdapter().will, "first")
      },
    })

    const secondPlugin: OberonPlugin = () => ({
      name: "second-plugin",
      bootstrap: async () => {
        events.push("second")
      },
    })

    await bootstrapOberon({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [firstPlugin, secondPlugin],
    })

    expect(events).toEqual([
      "function",
      "first",
      "second",
      "/:published",
      "/example:published",
      "site",
    ])
  })

  it("initialises Site state with component transform versions on bootstrap", async () => {
    const updateSite = vi.fn(async () => {})
    const identity = (props: Record<string, unknown>) => props

    const plugin: OberonPlugin = () => ({
      name: "site-init-plugin",
      adapter: {
        listPages: () => async () => [{ path: "/", componentKey: "page-home" }],
        getSite: () => async () => undefined,
        updateSite: () => updateSite,
      },
    })

    await bootstrapOberon({
      client: fromPartial<OberonClientConfig>({
        version: 1,
        components: {
          Hero: { transforms: [identity, identity] },
          Card: { transforms: [identity] },
          Footer: {},
        },
      }),
      plugins: [plugin],
    })

    expect(updateSite).toHaveBeenCalledExactlyOnceWith({
      version: 1,
      components: { Hero: 2, Card: 1, Footer: 0 },
      updatedAt: expect.any(Date),
      updatedBy: "system",
    })
  })
})

describe(
  "component migrations and site config",
  { tags: ["ai", "feature-runtime-composition"] },
  () => {
    const migrationUser: OberonUser = {
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
    }

    async function collectMigrationChunks(
      adapter: ReturnType<typeof initAdapter>,
      user: OberonUser = migrationUser,
    ) {
      const chunks: Array<TransformResult | MigrationResult> = []
      let chunk = await adapter.migrateData(user)

      while (true) {
        if (chunk.iteratorResult.value) {
          chunks.push(chunk.iteratorResult.value)
        }
        if (!chunk.next) {
          break
        }
        chunk = await chunk.next
      }

      return chunks
    }

    function createMemoryMigrationPlugin({
      site,
      components = [],
      revisions = [],
      onSaveRevision,
    }: {
      site?: OberonSite
      components?: OberonComponentRecord[]
      revisions?: OberonRevision[]
      onSaveRevision?: (rev: OberonRevision) => Promise<void> | void
    }) {
      const store = new Map(components.map((component) => [component.key, component]))
      const revStore = new Map(
        revisions.map((rev) => [`${rev.componentKey}:${rev.revisionId}`, rev]),
      )
      const kvStore = new Map<string, unknown>()
      let currentSite = site
      const saveRevision = vi.fn(async (rev: OberonRevision) => {
        await onSaveRevision?.(rev)
        revStore.set(`${rev.componentKey}:${rev.revisionId}`, rev)
        const existing = store.get(rev.componentKey)
        if (existing) {
          store.set(rev.componentKey, {
            ...existing,
            latestRevisionId: rev.revisionId,
            updatedAt: rev.createdAt,
            updatedBy: rev.createdBy,
          })
        }
        return rev
      })
      const publishComponent = vi.fn(
        async ({
          key,
          revisionId,
          publishedAt,
          publishedBy,
        }: {
          key: string
          revisionId: string
          publishedAt: Date
          publishedBy: string
        }) => {
          const existing = store.get(key)!
          const rev = revStore.get(`${key}:${revisionId}`)!
          store.set(key, {
            ...existing,
            publishedRevisionId: revisionId,
            publishedData: rev.data,
            publishedAt,
            publishedBy,
          })
          return {
            key,
            type: existing.type,
            publishedRevisionId: revisionId,
            publishedData: rev.data,
            publishedAt,
            publishedBy,
          }
        },
      )
      const updateSite = vi.fn(async (nextSite: OberonSite) => {
        currentSite = nextSite
      })

      const plugin: OberonPlugin = () => ({
        name: "memory-migration-plugin",
        version: "1.0.0",
        adapter: {
          getCurrentUser: () => async () => migrationUser,
          listComponents: () => async (type) =>
            [...store.values()]
              .filter((component) => !type || component.type === type)
              .map(({ publishedData: _, ...meta }) => meta),
          getComponent:
            () =>
            async ({ key }) =>
              store.get(key) ?? null,
          getRevision:
            () =>
            async ({ componentKey, revisionId }) =>
              revStore.get(`${componentKey}:${revisionId}`) ?? null,
          saveRevision: () => saveRevision,
          publishComponent: () => publishComponent,
          getSite: () => async () => currentSite,
          updateSite: () => updateSite,
          getKV:
            () =>
            async ({ namespace, key }) =>
              (kvStore.get(`${namespace}:${key}`) as never) ?? null,
          putKV:
            () =>
            async ({ namespace, key, value }) => {
              kvStore.set(`${namespace}:${key}`, value)
            },
        },
      })

      return { plugin, store, revStore, kvStore, saveRevision, publishComponent, updateSite }
    }

    it("reports component transform versions, plugin versions, and pending migrations in getConfig", async () => {
      const addTitle = (props: Record<string, unknown>) => ({ ...props, title: "default" })
      const disabledPlugin: OberonPlugin = () => ({
        name: "disabled-plugin",
        version: "0.1.0",
        disabled: true,
      })

      const { plugin } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 1, Card: 0 },
          updatedAt: new Date(),
          updatedBy: "system",
        },
      })

      const adapter = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [addTitle] },
            Card: { transforms: [addTitle] },
            NewBlock: { transforms: [addTitle] },
            Static: {},
          },
        }),
        plugins: [plugin, disabledPlugin],
      })

      await expect(adapter.getConfig()).resolves.toMatchObject({
        components: {
          Hero: 1,
          Card: 1,
          NewBlock: 1,
          Static: 0,
        },
        pendingMigrations: ["Card"],
        plugins: [
          { name: "memory-migration-plugin", version: "1.0.0", disabled: undefined },
          { name: "disabled-plugin", version: "0.1.0", disabled: true },
        ],
      })
    })

    it("distinguishes a denied migration from a terminal stream failure", async () => {
      let user: OberonUser = { ...migrationUser, role: "user" }
      const adapter = initAdapter({
        client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
        plugins: [
          () => ({
            name: "unavailable-site",
            adapter: {
              getCurrentUser: () => async () => user,
              getSite: () => async () => {
                throw new ResponseError("Cannot read Site state")
              },
            },
          }),
        ],
      })
      const client = createCmsClient("http://localhost/cms/api/rpc", (request) =>
        adapter.handleRequest(request, { method: "POST", path: "rpc" }),
      )
      await expect(client.site.migrate()).rejects.toMatchObject({ status: 403 })
      user = migrationUser
      const stream = await client.site.migrate()
      await expect(stream.next()).rejects.toThrow("Cannot read Site state")
    })

    it("returns no pending migrations when Site state is current or empty", async () => {
      const addTitle = (props: Record<string, unknown>) => ({ ...props, title: "default" })
      const { plugin, saveRevision, updateSite } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 1 },
          updatedAt: new Date(),
          updatedBy: "system",
        },
      })

      const adapter = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [addTitle] },
            NewBlock: { transforms: [addTitle] },
          },
        }),
        plugins: [plugin],
      })

      await expect(adapter.getConfig()).resolves.toMatchObject({
        components: { Hero: 1, NewBlock: 1 },
        pendingMigrations: false,
      })

      await expect(collectMigrationChunks(adapter)).resolves.toEqual([
        {
          type: "summary",
          error: [],
          success: [],
          total: 0,
        },
      ])
      expect(saveRevision).not.toHaveBeenCalled()
      expect(updateSite).not.toHaveBeenCalled()
    })

    it("streams transforms in order, skips applied transforms, and updates Site state", async () => {
      const step1 = (props: Record<string, unknown>) => ({ ...props, a: 1 })
      const step2 = (props: Record<string, unknown>) => ({ ...props, b: 2 })
      const step3 = (props: Record<string, unknown>) => ({
        ...props,
        c: Number(props.b ?? 0) + 1,
      })
      const untouchedTransform = (props: Record<string, unknown>) => ({
        ...props,
        touched: true,
      })

      const initialData = {
        content: [
          { type: "Hero", props: { id: "hero-1", title: "Hi" } },
          { type: "Current", props: { id: "current-1", label: "Keep" } },
        ],
        root: { props: { title: "Home" } },
      }
      const now = new Date("2025-01-01T00:00:00Z")

      const { plugin, store, updateSite } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 1, Current: 1 },
          updatedAt: now,
          updatedBy: "system",
        },
        components: [
          {
            key: "page-home",
            type: "page",
            latestRevisionId: rev1,
            publishedRevisionId: rev1,
            publishedData: initialData,
            updatedAt: now,
            updatedBy: "author@example.com",
            publishedAt: now,
            publishedBy: "author@example.com",
          },
        ],
        revisions: [
          {
            componentKey: "page-home",
            revisionId: rev1,
            data: initialData,
            createdAt: now,
            createdBy: "author@example.com",
          },
        ],
      })

      const adapter = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [step1, step2, step3] },
            Current: { transforms: [untouchedTransform] },
          },
        }),
        plugins: [plugin],
      })

      const client = createCmsClient("http://localhost/cms/api/rpc", (request) =>
        adapter.handleRequest(request, { method: "POST", path: "rpc" }),
      )
      const chunks = []
      for await (const chunk of await client.site.migrate()) chunks.push(chunk)
      expect(chunks).toEqual([
        { type: "transform", key: "page-home", status: "success" },
        { type: "summary", total: 1, success: ["page-home"], error: [] },
      ])

      expect(store.get("page-home")).toMatchObject({
        key: "page-home",
        updatedBy: "migration",
        publishedBy: "migration",
        publishedData: {
          content: [
            { type: "Hero", props: { id: "hero-1", title: "Hi", b: 2, c: 3 } },
            { type: "Current", props: { id: "current-1", label: "Keep" } },
          ],
        },
      })
      expect(store.get("page-home")?.publishedData?.content[0]?.props).not.toHaveProperty("a")
      expect(store.get("page-home")?.publishedData?.content[1]?.props).not.toHaveProperty("touched")

      expect(updateSite).toHaveBeenCalledExactlyOnceWith({
        version: 1,
        components: { Hero: 3, Current: 1 },
        updatedAt: expect.any(Date),
        updatedBy: migrationUser.email,
      })
    })

    it("handles missing components and isolates per-component migration errors", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
      const addFlag = (props: Record<string, unknown>) => ({ ...props, migrated: true })
      const now = new Date()

      const goodData = {
        content: [{ type: "Hero", props: { id: "hero-1" } }],
        root: { props: { title: "Good" } },
      }
      const failData = {
        content: [{ type: "Hero", props: { id: "hero-2" } }],
        root: { props: { title: "Failing" } },
      }

      const { plugin, saveRevision } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 0 },
          updatedAt: now,
          updatedBy: "system",
        },
        components: [
          {
            key: "a-good",
            type: "page",
            latestRevisionId: rev1,
            publishedRevisionId: rev1,
            publishedData: goodData,
            updatedAt: now,
            updatedBy: "author@example.com",
            publishedAt: now,
            publishedBy: "author@example.com",
          },
          {
            key: "b-failing",
            type: "page",
            latestRevisionId: rev1,
            publishedRevisionId: rev1,
            publishedData: failData,
            updatedAt: now,
            updatedBy: "author@example.com",
            publishedAt: now,
            publishedBy: "author@example.com",
          },
        ],
        onSaveRevision: (rev) => {
          if (rev.componentKey === "b-failing") {
            throw new Error("storage failure")
          }
        },
      })

      const missingKeyPlugin: OberonPlugin = () => ({
        name: "missing-key-overlay",
        adapter: {
          listComponents:
            ({ next }) =>
            async (type) => [
              ...(await next(type)),
              {
                key: "c-missing",
                type: "page",
                latestRevisionId: rev1,
                publishedRevisionId: rev1,
                updatedAt: now,
                updatedBy: "system",
                publishedAt: now,
                publishedBy: "system",
              },
            ],
        },
      })

      const adapter = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [addFlag] },
          },
        }),
        plugins: [plugin, missingKeyPlugin],
      })

      const chunks = await collectMigrationChunks(adapter)
      const summary = chunks.find((chunk): chunk is MigrationResult => chunk.type === "summary")

      expect(summary).toEqual({
        type: "summary",
        total: 3,
        success: expect.arrayContaining(["a-good", "c-missing"]),
        error: ["b-failing"],
      })
      expect(summary?.success).toHaveLength(2)
      expect(saveRevision).toHaveBeenCalledTimes(2)
      expect(consoleError).toHaveBeenCalledOnce()

      consoleError.mockRestore()
    })

    it("migrates publishedData and latestRevisionId independently without publishing unpublished edits", async () => {
      const rev2 = "01900000-0000-7000-8000-000000000002"
      const now = new Date("2025-01-01T00:00:00Z")
      const pageKey = "migration-page-key"
      const sharedKey = "/_shared/migration-shared"
      const publishedPageData = {
        ...INITIAL_DATA,
        content: [{ type: "Text", props: { id: "page-text", text: "published" } }],
      }
      const draftPageData = {
        ...INITIAL_DATA,
        content: [{ type: "Text", props: { id: "page-text", text: "draft" } }],
      }
      const sharedDraftData = {
        root: { props: { title: "Shared", exposures: [] } },
        content: [{ type: "Text", props: { id: "shared-text", text: "unpublished shared" } }],
      }

      const { plugin, store, revStore } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Text: 0 },
          updatedAt: now,
          updatedBy: "admin@example.com",
        },
        components: [
          {
            key: pageKey,
            type: "page",
            latestRevisionId: rev2,
            publishedRevisionId: rev1,
            publishedData: publishedPageData,
            updatedAt: now,
            updatedBy: "admin@example.com",
            publishedAt: now,
            publishedBy: "admin@example.com",
          },
          {
            key: sharedKey,
            type: "shared",
            latestRevisionId: rev1,
            publishedRevisionId: null,
            publishedData: null,
            updatedAt: now,
            updatedBy: "admin@example.com",
            publishedAt: null,
            publishedBy: null,
          },
        ],
        revisions: [
          {
            componentKey: pageKey,
            revisionId: rev1,
            data: publishedPageData,
            createdAt: now,
            createdBy: "admin@example.com",
          },
          {
            componentKey: pageKey,
            revisionId: rev2,
            data: draftPageData,
            createdAt: new Date(now.getTime() + 1000),
            createdBy: "admin@example.com",
          },
          {
            componentKey: sharedKey,
            revisionId: rev1,
            data: sharedDraftData,
            createdAt: now,
            createdBy: "admin@example.com",
          },
        ],
      })

      const adapter = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Text: {
              transforms: [
                (props: Record<string, unknown>) => ({
                  ...props,
                  text: `${String(props.text)} migrated`,
                }),
              ],
            },
          },
        }),
        plugins: [plugin],
      })

      const chunks = await collectMigrationChunks(adapter)
      const summary = chunks.find((chunk): chunk is MigrationResult => chunk.type === "summary")
      expect(summary).toMatchObject({
        error: [],
        success: expect.arrayContaining([pageKey, sharedKey]),
      })

      const migratedPage = store.get(pageKey)
      expect(migratedPage?.publishedData).toMatchObject({
        content: [{ props: { text: "published migrated" } }],
      })
      expect(migratedPage?.latestRevisionId).not.toBe(migratedPage?.publishedRevisionId)
      expect(revStore.get(`${pageKey}:${migratedPage!.latestRevisionId}`)?.data).toMatchObject({
        content: [{ props: { text: "draft migrated" } }],
      })

      const migratedShared = store.get(sharedKey)
      expect(migratedShared?.publishedRevisionId).toBeNull()
      expect(migratedShared?.publishedData).toBeNull()
      expect(revStore.get(`${sharedKey}:${migratedShared!.latestRevisionId}`)?.data).toMatchObject({
        content: [{ props: { text: "unpublished shared migrated" } }],
      })
    })

    it("applies only subsequent non-idempotent transforms on restore and skips unmigrated transforms", async () => {
      const increment = (props: Record<string, unknown>) => ({
        ...props,
        count: Number(props.count ?? 0) + 1,
      })
      const double = (props: Record<string, unknown>) => ({
        ...props,
        count: Number(props.count ?? 0) * 2,
      })
      const unmigratedTriple = (props: Record<string, unknown>) => ({
        ...props,
        count: Number(props.count ?? 0) * 3,
      })

      const revV0 = "01900000-0000-7000-8000-000000000010"
      const revV1 = "01900000-0000-7000-8000-000000000020"
      const t0 = new Date("2025-01-01T00:00:00Z")

      const dataV0 = {
        content: [
          { type: "Hero", props: { id: "hero-1", count: 5 } },
          { type: "Card", props: { id: "card-1", count: 10 } },
        ],
        root: { props: { title: "V0" } },
      }

      const { plugin, store, revStore, publishComponent } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 0, Card: 1 },
          updatedAt: t0,
          updatedBy: "system",
        },
        components: [
          {
            key: "page-home",
            type: "page",
            latestRevisionId: revV0,
            publishedRevisionId: revV0,
            publishedData: dataV0,
            updatedAt: t0,
            updatedBy: "author@example.com",
            publishedAt: t0,
            publishedBy: "author@example.com",
          },
        ],
        revisions: [
          {
            componentKey: "page-home",
            revisionId: revV0,
            data: dataV0,
            createdAt: t0,
            createdBy: "author@example.com",
          },
        ],
      })

      const adapterV1 = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [increment] },
            Card: { transforms: [increment] },
          },
        }),
        plugins: [plugin],
      })
      await collectMigrationChunks(adapterV1)

      const dataV1 = {
        content: [
          { type: "Hero", props: { id: "hero-1", count: 6 } },
          { type: "Card", props: { id: "card-1", count: 10 } },
        ],
        root: { props: { title: "V1" } },
      }
      await adapterV1.saveRevision({
        componentKey: "page-home",
        revisionId: revV1,
        data: dataV1,
        createdAt: new Date(Date.now() + 10),
        createdBy: "author@example.com",
      })

      await new Promise((resolve) => setTimeout(resolve, 20))

      const adapterV2 = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [increment, double] },
            Card: { transforms: [increment] },
          },
        }),
        plugins: [plugin],
      })
      await collectMigrationChunks(adapterV2)
      const revAfterM2 = store.get("page-home")!.latestRevisionId

      const adapterV3Unmigrated = initAdapter({
        client: fromPartial<OberonClientConfig>({
          version: 1,
          components: {
            Hero: { transforms: [increment, double, unmigratedTriple] },
            Card: { transforms: [increment] },
          },
        }),
        plugins: [plugin],
      })

      const publishCallsBeforeRestore = publishComponent.mock.calls.length
      const restoredV0 = await adapterV3Unmigrated.restoreRevision({
        componentKey: "page-home",
        revisionId: revV0,
        createdBy: "editor@example.com",
      })
      expect(restoredV0.data.content).toEqual([
        { type: "Hero", props: { id: "hero-1", count: 12 } },
        { type: "Card", props: { id: "card-1", count: 10 } },
      ])
      expect(publishComponent).toHaveBeenCalledTimes(publishCallsBeforeRestore)

      const restoredV1 = await adapterV3Unmigrated.restoreRevision({
        componentKey: "page-home",
        revisionId: revV1,
        createdBy: "editor@example.com",
      })
      expect(restoredV1.data.content).toEqual([
        { type: "Hero", props: { id: "hero-1", count: 12 } },
        { type: "Card", props: { id: "card-1", count: 10 } },
      ])

      const restoredM2 = await adapterV3Unmigrated.restoreRevision({
        componentKey: "page-home",
        revisionId: revAfterM2,
        createdBy: "editor@example.com",
      })
      expect(restoredM2.data).toEqual(revStore.get(`page-home:${revAfterM2}`)?.data)
    })
  },
)

describe("release preview mode", { tags: ["ai", "feature-runtime-composition"] }, () => {
  it("overlays staged revisions, renames, and unpublishes in resolvePath for authorized editors only", async () => {
    const now = new Date()
    const liveData = {
      root: { props: { title: "Live" } },
      content: [],
      zones: {},
    }
    const stagedData = {
      root: { props: { title: "Staged" } },
      content: [],
      zones: {},
    }
    const rev2 = "01900000-0000-7000-8000-000000000002"
    let currentUser: OberonUser | null = {
      id: "user-1",
      email: "editor@example.com",
      role: "user",
    }
    let cookieHeader = "oberon_release_preview=rel-1"
    const missing = new Error("not-found")

    const plugin: OberonPlugin = () => ({
      name: "release-preview-test",
      adapter: {
        getCurrentUser: () => async () => currentUser,
        getRequestHeaders: () => async () =>
          new Headers(cookieHeader ? { cookie: cookieHeader } : {}),
        notFound: () => () => {
          throw missing
        },
        getPageByPath:
          () =>
          async ({ path }) =>
            path === "/about" ? { path: "/about", componentKey: "page-about" } : null,
        listPages: () => async () => [
          { path: "/about", componentKey: "page-about" },
          { path: "/retiring", componentKey: "page-retiring" },
        ],
        getPublishedComponent:
          () =>
          async ({ key }) =>
            key === "page-about"
              ? {
                  key,
                  type: "page",
                  publishedRevisionId: rev1,
                  publishedData: liveData,
                  publishedAt: now,
                  publishedBy: "editor@example.com",
                }
              : null,
        getComponent:
          () =>
          async ({ key }) =>
            key === "page-about" || key === "page-retiring"
              ? {
                  key,
                  type: "page",
                  latestRevisionId: rev2,
                  publishedRevisionId: rev1,
                  publishedData: liveData,
                  updatedAt: now,
                  updatedBy: "editor@example.com",
                  publishedAt: now,
                  publishedBy: "editor@example.com",
                }
              : null,
        getRevision:
          () =>
          async ({ componentKey, revisionId }) =>
            componentKey === "page-about" && revisionId === rev2
              ? {
                  componentKey,
                  revisionId,
                  data: stagedData,
                  createdAt: now,
                  createdBy: "editor@example.com",
                }
              : null,
        getRelease:
          () =>
          async ({ id }) =>
            id === "rel-1"
              ? {
                  id: "rel-1",
                  title: "Launch",
                  status: "open",
                  previewSecret: null,
                  entries: {
                    "page-about": {
                      path: "/company",
                      publication: { action: "publish", revisionId: rev2 },
                    },
                    "page-retiring": {
                      publication: { action: "unpublish" },
                    },
                  },
                  createdAt: now,
                  createdBy: "editor@example.com",
                  updatedAt: now,
                  updatedBy: "editor@example.com",
                  publishedAt: null,
                  publishedBy: null,
                }
              : null,
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })
    await expect(resolvePath(adapter, "/company")).resolves.toEqual({
      path: "/company",
      data: stagedData,
    })
    await expect(resolvePath(adapter, "/about")).rejects.toBe(missing)
    await expect(resolvePath(adapter, "/retiring")).rejects.toBe(missing)

    // Unauthenticated visitors ignore the preview cookie and see live content
    currentUser = null
    await expect(resolvePath(adapter, "/about")).resolves.toEqual({
      path: "/about",
      data: liveData,
    })
    await expect(resolvePath(adapter, "/company")).rejects.toBe(missing)

    // Clearing the cookie also returns to live content
    currentUser = { id: "user-1", email: "editor@example.com", role: "user" }
    cookieHeader = ""
    await expect(resolvePath(adapter, "/about")).resolves.toEqual({
      path: "/about",
      data: liveData,
    })
  })

  it("sorts listPages results by path", async () => {
    const plugin: OberonPlugin = () => ({
      name: "list-pages-order-test",
      adapter: {
        listPages: () => async () => [
          { path: "/zeta", componentKey: "page-zeta" },
          { path: "/", componentKey: "page-home" },
          { path: "/about", componentKey: "page-about" },
        ],
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(adapter.listPages()).resolves.toEqual([
      { path: "/", componentKey: "page-home" },
      { path: "/about", componentKey: "page-about" },
      { path: "/zeta", componentKey: "page-zeta" },
    ])
  })
})
