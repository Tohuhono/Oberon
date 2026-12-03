import { describe, expect, it } from "@dev/vitest"

import { mapConcurrent } from "./map-concurrent"

async function collect<T>(gen: AsyncGenerator<T>): Promise<T[]> {
  const results: T[] = []
  for await (const value of gen) {
    results.push(value)
  }
  return results
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe("mapConcurrent", { tags: ["baseline"] }, () => {
  it("processes all items and returns all results", async () => {
    const results = await collect(mapConcurrent([1, 2, 3, 4], async (n) => n * 2, 2))
    expect(results.sort((a, b) => a - b)).toEqual([2, 4, 6, 8])
  })

  it("yields nothing for an empty array", async () => {
    const results = await collect(mapConcurrent([], async (n: number) => n, 2))
    expect(results).toEqual([])
  })

  it("respects concurrency limit", async () => {
    let inFlight = 0
    let maxInFlight = 0
    const twoInFlight = deferred()
    const gates = new Map<number, ReturnType<typeof deferred>>()
    const items = [1, 2, 3, 4, 5]
    for (const item of items) {
      gates.set(item, deferred())
    }

    const gen = mapConcurrent(
      items,
      async (n) => {
        inFlight++
        maxInFlight = Math.max(maxInFlight, inFlight)
        if (inFlight === 2) {
          twoInFlight.resolve()
        }
        await gates.get(n)?.promise
        inFlight--
        return n
      },
      2,
    )

    try {
      const firstPromise = gen.next()
      await twoInFlight.promise
      expect(inFlight).toBe(2)

      gates.get(1)?.resolve()
      await expect(firstPromise).resolves.toEqual({ done: false, value: 1 })

      for (const item of items) {
        gates.get(item)?.resolve()
      }

      const remaining: number[] = []
      for await (const value of gen) {
        remaining.push(value)
      }

      expect([1, ...remaining].sort((a, b) => a - b)).toEqual(items)
      expect(maxInFlight).toBe(2)
    } finally {
      for (const gate of gates.values()) {
        gate.resolve()
      }
      await gen.return(undefined)
    }
  })

  it("works with concurrency of 1 (sequential)", async () => {
    const order: number[] = []
    await collect(
      mapConcurrent(
        [1, 2, 3],
        async (n) => {
          order.push(n)
          return n
        },
        1,
      ),
    )
    expect(order).toEqual([1, 2, 3])
  })

  it("yields results before all items are processed", async () => {
    const items = [1, 2, 3, 4]
    const gates = new Map<number, ReturnType<typeof deferred>>()
    const completed = new Set<number>()
    for (const item of items) {
      gates.set(item, deferred())
    }

    const gen = mapConcurrent(
      items,
      async (n) => {
        await gates.get(n)?.promise
        completed.add(n)
        return n
      },
      4,
    )

    try {
      const firstPromise = gen.next()
      gates.get(1)?.resolve()

      const first = await firstPromise
      expect(first).toEqual({ done: false, value: 1 })
      expect(completed).toEqual(new Set([1]))

      for (const item of [2, 3, 4]) {
        gates.get(item)?.resolve()
      }

      const rest: number[] = []
      for await (const value of gen) {
        rest.push(value)
      }
      expect([1, ...rest].sort((a, b) => a - b)).toEqual(items)
    } finally {
      for (const gate of gates.values()) {
        gate.resolve()
      }
      await gen.return(undefined)
    }
  })
})
