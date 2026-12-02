import { fromPartial, type test as vitest } from "@dev/vitest"
import type { OberonPluginAdapter } from "@oberoncms/core"

import { testComponents } from "./adapter/components"
import { testImages } from "./adapter/images"
import { testKV } from "./adapter/key-value"
import { testSite } from "./adapter/site"
import { testUsers } from "./adapter/users"

export function createAdapterTest(baseTest: typeof vitest) {
  return baseTest.extend("adapter", { scope: "worker" }, async (): Promise<OberonPluginAdapter> => {
    return fromPartial<OberonPluginAdapter>({})
  })
}

export type AdapterTestAPI = ReturnType<typeof createAdapterTest>

export function createAdapterTests({
  description,
  test,
  getAdapter,
}: {
  description: string
  test: typeof vitest
  getAdapter: (onCleanup: (callback: () => Promise<void>) => void) => Promise<OberonPluginAdapter>
}) {
  const extendedTest = test.extend(
    "adapter",
    { scope: "worker" },
    // oxlint-disable-next-line no-empty-pattern
    async ({}, { onCleanup }) => getAdapter(onCleanup),
  )

  describeAdapterTests({ description, test: extendedTest })
}

export function describeAdapterTests({
  description,
  test,
}: {
  description: string
  test: AdapterTestAPI
}) {
  test.describe(description, () => {
    testKV(test)
    testComponents(test)
    testImages(test)
    testUsers(test)
    testSite(test)
  })
}
