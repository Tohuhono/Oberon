import fs from "node:fs"
import { readFile, stat } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

import enhancedResolve from "enhanced-resolve"
import { compile } from "tailwindcss"
import tailwindPlugin from "tailwindcss/plugin"

import type { TailwindCompileModule, TailwindEntry } from "./entry.oberon-tailwind"
import { tailwindLookupKey } from "./lookup-key"

const REFERENCE_ENTRY_CSS = [
  '@reference "entry";',
  "@layer utilities {",
  "  @tailwind utilities;",
  "}",
].join("\n")

const RELATIVE_IMPORT_PATTERNS = [
  /\b(?:import|export)\s+[^'";]*?\bfrom\s+['"]([^'"\n]+)['"]/gu,
  /\bimport\s+['"]([^'"\n]+)['"]/gu,
  /\brequire\s*\(\s*['"`]([^'"`\n]+)['"`]\s*\)/gu,
]

const { CachedInputFileSystem, ResolverFactory } = enhancedResolve

function createResolvers() {
  const fileSystem = new CachedInputFileSystem(fs, 4000)

  const cssResolver = ResolverFactory.createResolver({
    fileSystem,
    useSyncFileSystemCalls: true,
    extensions: [".css"],
    mainFields: ["style"],
    conditionNames: ["style"],
  })

  const esmResolver = ResolverFactory.createResolver({
    fileSystem,
    useSyncFileSystemCalls: true,
    extensions: [".js", ".cjs", ".mjs", ".ts", ".cts", ".mts", ".json"],
    conditionNames: ["node", "import"],
  })

  const cjsResolver = ResolverFactory.createResolver({
    fileSystem,
    useSyncFileSystemCalls: true,
    extensions: [".js", ".cjs", ".mjs", ".ts", ".cts", ".mts", ".json"],
    conditionNames: ["node", "require"],
  })

  function resolveWith(
    resolver: ReturnType<typeof ResolverFactory.createResolver>,
    id: string,
    dir: string,
  ) {
    return new Promise<string>((resolve, reject) => {
      resolver.resolve({}, dir, id, {}, (error, result) => {
        if (error || !result) {
          reject(error ?? new Error(`Could not resolve '${id}' from '${dir}'`))
          return
        }
        resolve(result)
      })
    })
  }

  return {
    resolveCss: (id: string, dir: string) => resolveWith(cssResolver, id, dir),
    resolveModule: (id: string, dir: string) =>
      resolveWith(esmResolver, id, dir).catch(() => resolveWith(cjsResolver, id, dir)),
  }
}

async function collectRelativeJsDeps(
  entryFile: string,
  resolveModule: (id: string, dir: string) => Promise<string>,
  seen = new Set<string>(),
) {
  if (seen.has(entryFile)) return seen
  seen.add(entryFile)

  const content = await readFile(entryFile, "utf8").catch(() => null)
  if (!content) return seen

  const dir = path.dirname(entryFile)
  for (const pattern of RELATIVE_IMPORT_PATTERNS) {
    for (const match of content.matchAll(pattern)) {
      const specifier = match[1]
      if (!specifier?.startsWith(".")) continue
      const resolved = await resolveModule(specifier, dir).catch(() => null)
      if (resolved) {
        await collectRelativeJsDeps(resolved, resolveModule, seen)
      }
    }
  }

  return seen
}

async function readStylesheetContent(resolvedPath: string) {
  const dir = path.dirname(resolvedPath)
  const file = path.basename(resolvedPath)

  if (file === "index.css" && path.basename(dir) === "tailwindcss") {
    const themePath = path.join(dir, "theme.css")
    if ((await stat(themePath).catch(() => null))?.isFile()) {
      return readFile(themePath, "utf8")
    }
  }

  if (file === "preflight.css" && path.basename(dir) === "tailwindcss") {
    return ""
  }

  return readFile(resolvedPath, "utf8")
}

const noopPlugin = tailwindPlugin.withOptions(() => () => {})

async function traceTailwindCss(cssPath: string, onDependency?: (filePath: string) => void) {
  const entryPath = path.resolve(cssPath)
  const resolvers = createResolvers()
  const keyToDir = new Map<string, string>()
  const stylesheets: TailwindEntry["stylesheets"] = {}
  const modules: Array<{
    lookupKey: string
    path: string
    base: string
    resolvedPath: string
  }> = []
  let nextStylesheetId = 0
  let nextModuleId = 0

  await compile(REFERENCE_ENTRY_CSS, {
    base: "",
    loadStylesheet: async (id, base) => {
      const resolvedPath =
        base === "" && id === "entry"
          ? entryPath
          : await resolvers.resolveCss(id, keyToDir.get(base) ?? path.dirname(entryPath))

      onDependency?.(resolvedPath)

      const key = `s${nextStylesheetId++}`
      keyToDir.set(key, path.dirname(resolvedPath))
      const content = await readStylesheetContent(resolvedPath)
      const record = { path: key, base: key, content }
      stylesheets[tailwindLookupKey(base, id)] = record
      return record
    },
    loadModule: async (id, base, resourceHint) => {
      const fromDir = keyToDir.get(base) ?? path.dirname(entryPath)
      const resolvedPath = await resolvers.resolveModule(id, fromDir)

      onDependency?.(resolvedPath)
      if (id.startsWith(".")) {
        for (const dep of await collectRelativeJsDeps(resolvedPath, resolvers.resolveModule)) {
          onDependency?.(dep)
        }
      }

      const key = `m${nextModuleId++}`
      modules.push({ lookupKey: tailwindLookupKey(base, id), path: key, base, resolvedPath })
      return {
        path: key,
        base,
        module: resourceHint === "config" ? {} : noopPlugin,
      }
    },
  })

  return {
    css: REFERENCE_ENTRY_CSS,
    stylesheets,
    modules,
  }
}

export async function generateTailwindEntryModule(
  cssPath: string,
  options?: {
    importerDir?: string
    onDependency?: (filePath: string) => void
  },
) {
  const traced = await traceTailwindCss(cssPath, options?.onDependency)

  const imports = traced.modules.map((mod, index) => {
    const relative = options?.importerDir
      ? path.relative(options.importerDir, mod.resolvedPath).replaceAll("\\", "/")
      : mod.resolvedPath
    const specifier = options?.importerDir && !relative.startsWith(".") ? `./${relative}` : relative
    return `import _mod${index} from ${JSON.stringify(specifier)}`
  })

  const moduleEntries = traced.modules.map(
    (mod, index) =>
      `  ${JSON.stringify(mod.lookupKey)}: { path: ${JSON.stringify(mod.path)}, base: ${JSON.stringify(mod.base)}, module: unwrap(_mod${index}, ${JSON.stringify(mod.path)}) },`,
  )

  return [
    ...imports,
    "const unwrap = (mod, id) => {",
    '  const first = mod && typeof mod === "object" && "default" in mod ? mod.default : mod',
    '  const second = first && typeof first === "object" && "default" in first ? first.default : first',
    '  if (typeof second === "function" || (typeof second === "object" && second !== null)) return second',
    "  throw new Error(`Invalid Tailwind module export: ${id}`)",
    "}",
    "export const tailwindEntry = {",
    `  css: ${JSON.stringify(traced.css)},`,
    `  stylesheets: ${JSON.stringify(traced.stylesheets)},`,
    "  modules: {",
    ...moduleEntries,
    "  },",
    "  isBundled: true,",
    "}",
    "",
  ].join("\n")
}

function unwrapImportedModule(mod: unknown, resolvedPath: string): TailwindCompileModule {
  const first = mod && typeof mod === "object" && "default" in mod ? mod.default : mod
  const second = first && typeof first === "object" && "default" in first ? first.default : first
  if (typeof second === "function" || (typeof second === "object" && second !== null)) {
    return second
  }
  throw new Error(`Invalid Tailwind module export from ${resolvedPath}`)
}

export async function loadTailwindEntryFromDisk(cssPath: string): Promise<TailwindEntry> {
  const traced = await traceTailwindCss(cssPath)
  const modules: TailwindEntry["modules"] = {}

  for (const mod of traced.modules) {
    const imported: unknown = await import(pathToFileURL(mod.resolvedPath).href)
    modules[mod.lookupKey] = {
      path: mod.path,
      base: mod.base,
      module: unwrapImportedModule(imported, mod.resolvedPath),
    }
  }

  return {
    css: traced.css,
    stylesheets: traced.stylesheets,
    modules,
    isBundled: false,
  }
}
