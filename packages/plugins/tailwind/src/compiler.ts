import "server-cli-only"
import { compile } from "tailwindcss"

import { tailwindEntry, type TailwindEntry } from "./entry.oberon-tailwind"
import { tailwindLookupKey } from "./lookup-key"

export function createCssBuilder(
  getEntry: () => Promise<TailwindEntry> | TailwindEntry = () => tailwindEntry,
) {
  let cachedCompiler: Awaited<ReturnType<typeof compile>> | null = null

  return async function buildCss(classes: string[]) {
    try {
      const compiler =
        cachedCompiler ??
        (await (async () => {
          const entry = await getEntry()
          return compile(entry.css, {
            base: "",
            loadStylesheet: (id, base) => {
              const found = entry.stylesheets[tailwindLookupKey(base, id)]
              return found
                ? Promise.resolve(found)
                : Promise.reject(new Error(`Unexpected stylesheet import: ${id}`))
            },
            loadModule: (id, base) => {
              const found = entry.modules[tailwindLookupKey(base, id)]
              return found
                ? Promise.resolve({
                    path: found.path,
                    base: found.base,
                    module: found.module,
                  })
                : Promise.reject(new Error(`Unexpected module import: ${id}`))
            },
          })
        })())

      const css = compiler.build(classes)
      cachedCompiler = compiler
      return css
    } catch (error) {
      cachedCompiler = null
      throw error
    }
  }
}
