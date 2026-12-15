import "server-cli-only"
import { compile } from "tailwindcss"

import { tailwindEntry } from "./entry.oberon-tailwind"

async function loadEntry(cssPath: string) {
  if (tailwindEntry.css) return tailwindEntry

  const { loadTailwindEntryFromDisk } = await import(
    /* @vite-ignore */
    /* turbopackIgnore: true */
    /* webpackIgnore: true */
    "./resolve.js"
  )
  return loadTailwindEntryFromDisk(cssPath)
}

export function createCssBuilder(cssPath: string) {
  let cachedCompiler: Awaited<ReturnType<typeof compile>> | null = null

  return async function buildCss(classes: string[]) {
    try {
      if (!cachedCompiler) {
        const entry = await loadEntry(cssPath)
        cachedCompiler = await compile(entry.css, {
          base: "",
          loadStylesheet: async (id, base) => {
            const found = entry.stylesheets[`${base}\0${id}`]
            if (!found) throw new Error(`Unexpected stylesheet import: ${id}`)
            return found
          },
          loadModule: async (id, base) => {
            const found = entry.modules[`${base}\0${id}`]
            if (!found) throw new Error(`Unexpected module import: ${id}`)
            return found
          },
        })
      }

      return cachedCompiler.build(classes)
    } catch (error) {
      cachedCompiler = null
      throw error
    }
  }
}
