import { initConfig } from "@dev/vite"

import { inlineTailwindTheme } from "./inline-tailwind-theme.js"

export default initConfig({
  plugins: [inlineTailwindTheme()],
})
