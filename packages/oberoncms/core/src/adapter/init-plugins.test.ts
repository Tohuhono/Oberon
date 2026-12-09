import { describe, expect, fromPartial, it } from "@dev/vitest"

import { initAdapter } from "../adapter"
import { type OberonClientConfig, type OberonPlugin } from "../lib/dtd"

function initTestPlugins(plugins: OberonPlugin[] = []) {
  return initAdapter({
    client: fromPartial<OberonClientConfig>({ version: 1, components: {} }),
    plugins,
  })
}

describe("initPlugins key value store", { tags: ["ai", "issue-318"] }, () => {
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
})
