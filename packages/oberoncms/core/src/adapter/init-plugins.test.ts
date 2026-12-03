import { describe, expect, fromPartial, it } from "@dev/vitest"

import { initAdapter, mockPlugin, notImplemented as adapterNotImplemented } from "../adapter"
import { notImplemented } from "../index"
import { NotImplementedError, type OberonClientConfig, type OberonPlugin } from "../lib/dtd"

function initTestPlugins(plugins: OberonPlugin[] = []) {
  return initAdapter({
    client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
    plugins,
  })
}

describe("initPlugins key value store", { tags: ["ai", "issue-318"] }, () => {
  it("exposes a fallback KV contract before a database plugin implements it", async () => {
    const adapter = initTestPlugins()

    expect(() => adapter.getKV({ namespace: "tailwind", key: "state" })).toThrow(
      new NotImplementedError(
        "No oberon plugin provided for getKV action, please check your oberon adapter configuration.",
      ),
    )
    expect(() =>
      adapter.putKV({ namespace: "tailwind", key: "state", value: { activeHash: "abc123" } }),
    ).toThrow(
      new NotImplementedError(
        "No oberon plugin provided for putKV action, please check your oberon adapter configuration.",
      ),
    )
    expect(() => adapter.deleteKV({ namespace: "tailwind", key: "state" })).toThrow(
      new NotImplementedError(
        "No oberon plugin provided for deleteKV action, please check your oberon adapter configuration.",
      ),
    )
  })

  it("lets the mock plugin override KV methods with demo-only stubs", async () => {
    const adapter = initTestPlugins([mockPlugin])

    expect(() => adapter.getKV({ namespace: "mock-plugin", key: "state" })).toThrow(
      new NotImplementedError("This action is not available in the demo"),
    )
    expect(() =>
      adapter.putKV({
        namespace: "mock-plugin",
        key: "state",
        value: { activeHash: "abc123" },
      }),
    ).toThrow(new NotImplementedError("This action is not available in the demo"))
    expect(() => adapter.deleteKV({ namespace: "mock-plugin", key: "state" })).toThrow(
      new NotImplementedError("This action is not available in the demo"),
    )
  })

  it("uses deterministic plugin precedence when competing plugins provide the same capability", async () => {
    const firstPlugin: OberonPlugin = () => ({
      name: "first-kv-plugin",
      adapter: {
        getKV: () => async () => "from-first",
      },
    })

    const secondPlugin: OberonPlugin = () => ({
      name: "second-kv-plugin",
      adapter: {
        getKV: () => async () => "from-second",
      },
    })

    const firstThenSecond = initTestPlugins([firstPlugin, secondPlugin])
    const secondThenFirst = initTestPlugins([secondPlugin, firstPlugin])

    await expect(firstThenSecond.getKV({ namespace: "test", key: "precedence" })).resolves.toBe(
      "from-second",
    )
    await expect(secondThenFirst.getKV({ namespace: "test", key: "precedence" })).resolves.toBe(
      "from-first",
    )
  })
})

describe("initPlugins adapter hooks", { tags: ["ai", "issue-362"] }, () => {
  it("gives earlier hooks later capabilities while preserving middleware order", async () => {
    const events: string[] = []

    const provider: OberonPlugin = () => ({
      name: "provider",
      adapter: {
        addUser: () => async (user) => {
          events.push(`provider ${user.email}`)
          return { id: "user-1", ...user }
        },
      },
    })
    const middleware: OberonPlugin = () => ({
      name: "middleware",
      adapter: {
        addUser:
          ({ getAdapter, next }) =>
          async (user) => {
            const adapterType = typeof getAdapter().will
            events.push(adapterType)
            const suffix = String(await getAdapter().getKV({ namespace: "test", key: "suffix" }))
            events.push(suffix)
            const result = await next({ ...user, email: `${user.email}.forwarded` })
            events.push(`returned ${result.id}`)
            return result
          },
      },
    })
    const laterCapability: OberonPlugin = () => ({
      name: "later-capability",
      adapter: {
        getKV:
          () =>
          async ({ namespace, key }) => {
            events.push(`${namespace}/${key}`)
            return "later capability"
          },
      },
    })

    const adapter = initTestPlugins([provider, middleware, laterCapability])

    await expect(adapter.addUser({ email: "user@example.com", role: "user" })).resolves.toEqual({
      id: "user-1",
      email: "user@example.com.forwarded",
      role: "user",
    })
    expect(events).toEqual([
      "function",
      "test/suffix",
      "later capability",
      "provider user@example.com.forwarded",
      "returned user-1",
    ])
  })

  it("rejects final adapter access while hook factories are composing", () => {
    const eagerPlugin: OberonPlugin = () => ({
      name: "eager-plugin",
      adapter: {
        addUser: ({ getAdapter, next }) => {
          expect(getAdapter).toThrow("Adapter used before initialization")
          return next
        },
      },
    })

    expect(() => initTestPlugins([eagerPlugin])).not.toThrow()
  })

  it("re-exports the same notImplemented helper from core and adapter entrypoints", () => {
    expect(adapterNotImplemented).toBe(notImplemented)
  })
})
