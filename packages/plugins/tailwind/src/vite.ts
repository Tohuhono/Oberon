import path from "node:path"

import type { Plugin, ViteDevServer } from "vite"

import { generateTailwindEntryModule } from "./resolve"

const MARKER_PATTERN = /\.oberon-tailwind\.js(?:\?.*)?$/u

export function oberonTailwind({ css }: { css: string }): Plugin {
  const resolvedCss = path.resolve(css)
  const watchedDeps = new Set<string>()
  let markerModuleId: string | null = null
  let watcher: ViteDevServer["watcher"] | null = null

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
    configureServer(server) {
      watcher = server.watcher
      for (const dep of watchedDeps) {
        watcher.add(dep)
      }
    },
    async load(id) {
      if (!MARKER_PATTERN.test(id)) return
      markerModuleId = id
      watchedDeps.clear()

      return generateTailwindEntryModule(resolvedCss, {
        importerDir: path.dirname(id.split("?")[0] ?? id),
        onDependency: (dep) => {
          watchedDeps.add(dep)
          this.addWatchFile(dep)
          watcher?.add(dep)
        },
      })
    },
    hotUpdate(ctx) {
      if (!markerModuleId || !watchedDeps.has(path.resolve(ctx.file))) return
      const mod = this.environment.moduleGraph.getModuleById(markerModuleId)
      if (mod) {
        this.environment.moduleGraph.invalidateModule(mod)
      }
    },
  }
}
