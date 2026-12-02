import { initTestConfig } from "@dev/vitest/config"

const baseConfig = initTestConfig()

export default {
  ...baseConfig,
  test: {
    ...baseConfig.test,
    globalSetup: ["./src/test/global-setup.ts"],
  },
}
