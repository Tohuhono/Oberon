import { initTestConfig } from "@dev/vitest/config"
import { mergeConfig } from "vitest/config"

import { inlineTailwindTheme } from "./inline-tailwind-theme.js"

export default mergeConfig(initTestConfig(), {
  plugins: [inlineTailwindTheme()],
})
