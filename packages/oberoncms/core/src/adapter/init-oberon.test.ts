import { describe, expect, fromPartial, it, vi } from "@dev/vitest"

import { bootstrapOberon, createActionHandler, initAdapter } from "../adapter"
import { defineConfig } from "../index"
import {
  INITIAL_DATA,
  NotImplementedError,
  type MigrationResult,
  type OberonClientConfig,
  type OberonComponentRecord,
  type OberonPlugin,
  type OberonSite,
  type OberonUser,
  type TransformResult,
} from "../lib/dtd"
import { getInitialData } from "./get-initial-data"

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

  it("returns action handlers backed by runtime adapter composition", async () => {
    const databasePlugin: OberonPlugin = () => ({
      name: "database-plugin",
      adapter: {
        listComponents:
          () =>
          async (type = "page") => [
            { key: "/database", type, updatedAt: new Date(), updatedBy: "system" },
          ],
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [databasePlugin],
    })
    const actionHandler = createActionHandler(adapter)

    await expect(actionHandler.getAllPaths()).resolves.toEqual({
      status: "success",
      result: [{ path: ["database"] }],
    })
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
    await expect(actionHandler.getAllUsers()).resolves.toEqual({
      status: "error",
      message: "You do not have permission to perform this action",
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

  it.each(["/", "/guides/start"])("resolves Page data for %s", async (key) => {
    const page = getInitialData()
    const getComponent = vi.fn(async () => page)
    const plugin: OberonPlugin = () => ({
      name: "page-resolution",
      adapter: {
        getComponent: () => getComponent,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(createActionHandler(adapter).resolvePath({ key })).resolves.toEqual({
      key,
      data: page.data,
    })
    expect(getComponent).toHaveBeenCalledExactlyOnceWith({ key })
  })

  it("routes a missing Page through the routing adapter", async () => {
    const missing = new Error("not-found")
    const notFound = vi.fn((): never => {
      throw missing
    })
    const plugin: OberonPlugin = () => ({
      name: "missing-page",
      adapter: {
        getComponent: () => async () => null,
        notFound: () => notFound,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(createActionHandler(adapter).resolvePath({ key: "/missing" })).rejects.toBe(
      missing,
    )
    expect(notFound).toHaveBeenCalledOnce()
  })

  it("checks Page permission before path resolution reads data", async () => {
    const getComponent = vi.fn(async () => getInitialData())
    const plugin: OberonPlugin = () => ({
      name: "private-pages",
      adapter: {
        hasPermission: () => () => false,
        getCurrentUser: () => async () => null,
        getComponent: () => getComponent,
      },
    })
    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(createActionHandler(adapter).resolvePath({ key: "/private" })).rejects.toThrow(
      "You do not have permission to perform this action",
    )
    expect(getComponent).not.toHaveBeenCalled()
  })
})

describe("phase-aware plugin composition", { tags: ["ai", "feature-runtime-composition"] }, () => {
  it("uses one Oberon config for runtime and bootstrap composition", async () => {
    const phases: string[] = []

    const plugin: OberonPlugin = ({ phase }) => {
      phases.push(phase)

      return {
        name: "shared-config-plugin",
        adapter: {
          listComponents: () => async () => [],
          getSite: () => async () => undefined,
          updateComponent: () => async () => {},
          updateSite: () => async () => {},
        },
      }
    }

    const config = defineConfig({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    initAdapter(config)
    await bootstrapOberon(config)

    expect(phases).toEqual(["runtime", "bootstrap"])
  })

  it("passes runtime and bootstrap phase context to plugins", async () => {
    const phases: string[] = []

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
                          key: "/runtime",
                          type: "page",
                          updatedAt: new Date(),
                          updatedBy: "system",
                        },
                      ]
                    : [],
              }
            : {
                listComponents: () => async () => [],
                getSite: () => async () => undefined,
                updateComponent: () => async () => {},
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
      { key: "/runtime", type: "page", updatedAt: expect.any(Date), updatedBy: "system" },
    ])
    expect(phases).toEqual(["runtime", "bootstrap"])
  })

  it("runs bootstrap hooks sequentially before welcome page initialisation", async () => {
    const events: string[] = []

    const firstPlugin: OberonPlugin = ({ getAdapter }) => ({
      name: "first-plugin",
      adapter: {
        listComponents: () => async () => [],
        getSite: () => async () => undefined,
        updateComponent: () => async (component) => {
          events.push(component.key)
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

    expect(events).toEqual(["function", "first", "second", "/", "/example", "site"])
  })

  it("initialises Site state with component transform versions on bootstrap", async () => {
    const updateSite = vi.fn(async () => {})
    const identity = (props: Record<string, unknown>) => props

    const plugin: OberonPlugin = () => ({
      name: "site-init-plugin",
      adapter: {
        listComponents: () => async () => [
          { key: "/", type: "page", updatedAt: new Date(), updatedBy: "system" },
        ],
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

describe("component timestamping", { tags: ["ai", "feature-runtime-composition"] }, () => {
  it("stamps updatedAt consistently on both addComponent and updateComponent", async () => {
    const added: OberonComponentRecord[] = []
    const updated: OberonComponentRecord[] = []

    const plugin: OberonPlugin = () => ({
      name: "timestamp-plugin",
      adapter: {
        addComponent: () => async (component) => {
          added.push(component)
        },
        updateComponent: () => async (component) => {
          updated.push(component)
        },
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    const before = new Date()
    await adapter.addComponent({
      key: "/new",
      type: "page",
      data: INITIAL_DATA,
      updatedBy: "editor@example.com",
    })
    await adapter.updateComponent({
      key: "/new",
      type: "page",
      data: INITIAL_DATA,
      updatedBy: "editor@example.com",
    })
    const after = new Date()

    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({
      key: "/new",
      type: "page",
      data: INITIAL_DATA,
      updatedBy: "editor@example.com",
      updatedAt: expect.any(Date),
    })
    expect(added[0]!.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
    expect(added[0]!.updatedAt.getTime()).toBeLessThanOrEqual(after.getTime())

    expect(updated).toHaveLength(1)
    expect(updated[0]).toMatchObject({
      key: "/new",
      type: "page",
      data: INITIAL_DATA,
      updatedBy: "editor@example.com",
      updatedAt: expect.any(Date),
    })
    expect(updated[0]!.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
    expect(updated[0]!.updatedAt.getTime()).toBeLessThanOrEqual(after.getTime())
  })

  it("delegates updatedAt stamping from addComponent action handler to runtime composition", async () => {
    const added: OberonComponentRecord[] = []
    const plugin: OberonPlugin = () => ({
      name: "action-timestamp-plugin",
      adapter: {
        getCurrentUser: () => async () => ({
          id: "user-1",
          email: "author@example.com",
          role: "admin",
        }),
        addComponent: () => async (component) => {
          added.push(component)
        },
      },
    })

    const adapter = initAdapter({
      client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
      plugins: [plugin],
    })

    await expect(
      createActionHandler(adapter).addComponent({ key: "/about", type: "page" }),
    ).resolves.toEqual({
      status: "success",
      message: undefined,
      result: undefined,
    })

    expect(added).toEqual([
      {
        key: "/about",
        type: "page",
        data: INITIAL_DATA,
        updatedAt: expect.any(Date),
        updatedBy: "author@example.com",
      },
    ])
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
      onUpdateComponent,
    }: {
      site?: OberonSite
      components?: OberonComponentRecord[]
      onUpdateComponent?: (component: OberonComponentRecord) => Promise<void> | void
    }) {
      const store = new Map(components.map((component) => [component.key, component]))
      let currentSite = site
      const updateComponent = vi.fn(async (component: OberonComponentRecord) => {
        await onUpdateComponent?.(component)
        store.set(component.key, component)
      })
      const updateSite = vi.fn(async (nextSite: OberonSite) => {
        currentSite = nextSite
      })

      const plugin: OberonPlugin = () => ({
        name: "memory-migration-plugin",
        version: "1.0.0",
        adapter: {
          listComponents: () => async (type) =>
            [...store.values()]
              .filter((component) => !type || component.type === type)
              .map(({ key, type: componentType, updatedAt, updatedBy }) => ({
                key,
                type: componentType,
                updatedAt,
                updatedBy,
              })),
          getComponent:
            () =>
            async ({ key }) =>
              store.get(key) ?? null,
          updateComponent: () => updateComponent,
          getSite: () => async () => currentSite,
          updateSite: () => updateSite,
        },
      })

      return { plugin, store, updateComponent, updateSite, getSite: () => currentSite }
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

    it("returns no pending migrations when Site state is current or empty", async () => {
      const addTitle = (props: Record<string, unknown>) => ({ ...props, title: "default" })
      const { plugin, updateComponent, updateSite } = createMemoryMigrationPlugin({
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
      expect(updateComponent).not.toHaveBeenCalled()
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

      const { plugin, store, updateSite } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 1, Current: 1 },
          updatedAt: new Date("2025-01-01T00:00:00Z"),
          updatedBy: "system",
        },
        components: [
          {
            key: "/home",
            type: "page",
            data: {
              content: [
                { type: "Hero", props: { id: "hero-1", title: "Hi" } },
                { type: "Current", props: { id: "current-1", label: "Keep" } },
              ],
              root: { props: { title: "Home" } },
            },
            updatedAt: new Date("2025-01-01T00:00:00Z"),
            updatedBy: "author@example.com",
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

      const chunks = await collectMigrationChunks(adapter)

      expect(chunks).toEqual([
        { type: "transform", key: "/home", status: "success" },
        { type: "summary", total: 1, success: ["/home"], error: [] },
      ])

      expect(store.get("/home")).toMatchObject({
        key: "/home",
        updatedBy: "migration",
        updatedAt: expect.any(Date),
        data: {
          content: [
            { type: "Hero", props: { id: "hero-1", title: "Hi", b: 2, c: 3 } },
            { type: "Current", props: { id: "current-1", label: "Keep" } },
          ],
        },
      })
      expect(store.get("/home")?.data.content[0]?.props).not.toHaveProperty("a")
      expect(store.get("/home")?.data.content[1]?.props).not.toHaveProperty("touched")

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

      const { plugin, updateComponent } = createMemoryMigrationPlugin({
        site: {
          version: 1,
          components: { Hero: 0 },
          updatedAt: new Date(),
          updatedBy: "system",
        },
        components: [
          {
            key: "/a-good",
            type: "page",
            data: {
              content: [{ type: "Hero", props: { id: "hero-1" } }],
              root: { props: { title: "Good" } },
            },
            updatedAt: new Date(),
            updatedBy: "author@example.com",
          },
          {
            key: "/b-failing",
            type: "page",
            data: {
              content: [{ type: "Hero", props: { id: "hero-2" } }],
              root: { props: { title: "Failing" } },
            },
            updatedAt: new Date(),
            updatedBy: "author@example.com",
          },
        ],
        onUpdateComponent: (component) => {
          if (component.key === "/b-failing") {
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
                key: "/c-missing",
                type: "page",
                updatedAt: new Date(),
                updatedBy: "system",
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
        success: expect.arrayContaining(["/a-good", "/c-missing"]),
        error: ["/b-failing"],
      })
      expect(summary?.success).toHaveLength(2)
      expect(updateComponent).toHaveBeenCalledTimes(2)
      expect(consoleError).toHaveBeenCalledOnce()

      consoleError.mockRestore()
    })
  },
)
