import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)

// Inline tailwindcss/theme.css into theme-css.ts at Vite build/test time so serverless
// runtimes do not depend on untraced CSS files in node_modules.
export function inlineTailwindTheme() {
  const targetPath = path.resolve(import.meta.dirname, "src/theme-css.ts")
  return {
    name: "inline-tailwindcss-theme",
    enforce: "pre",
    async load(id) {
      if (id === targetPath) {
        const themePath = require.resolve("tailwindcss/theme.css")
        const css = await readFile(themePath, "utf8")
        return `export const themeCss = ${JSON.stringify(css)}`
      }
    },
  }
}
