import path from "node:path"

import type { Plugin } from "vite"

import { generateTailwindEntryModule } from "./resolve"

export function oberonTailwind({ css }: { css: string }): Plugin {
  const resolvedCss = path.resolve(css)

  return {
    name: "oberon-tailwind",
    enforce: "pre",
    applyToEnvironment(environment) {
      return environment.name !== "client"
    },
    configEnvironment(name, config) {
      if (name === "client") return
      const current = config.resolve?.noExternal
      if (current === true) return
      const list = Array.isArray(current) ? current : current ? [current] : []
      return {
        resolve: {
          noExternal: [...list, "@oberoncms/plugin-tailwind"],
        },
      }
    },
    async load(id) {
      const filePath = id.split("?")[0] ?? id
      if (!filePath.endsWith(".oberon-tailwind.js")) return

      return generateTailwindEntryModule(resolvedCss, {
        importerDir: path.dirname(filePath),
        onDependency: (dep) => {
          this.addWatchFile(dep)
        },
      })
    },
  }
}
