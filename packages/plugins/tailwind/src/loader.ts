import path from "node:path"

import { z } from "zod"

import { generateTailwindEntryModule } from "./resolve"

const loaderOptionsSchema = z.object({
  css: z.string().min(1),
})

function oberonTailwindLoader(this: {
  resourcePath: string
  async: () => (error: Error | null, result?: string) => void
  getOptions: () => unknown
  addDependency: (filePath: string) => void
}) {
  const callback = this.async()
  const parsed = loaderOptionsSchema.safeParse(this.getOptions())

  if (!parsed.success) {
    callback(new Error("@oberoncms/plugin-tailwind loader requires a `css` option"))
    return
  }

  generateTailwindEntryModule(parsed.data.css, {
    importerDir: path.dirname(this.resourcePath),
    onDependency: (dep) => {
      this.addDependency(dep)
    },
  }).then(
    (code) => {
      callback(null, code)
    },
    (error: unknown) => {
      callback(error instanceof Error ? error : new Error(String(error)))
    },
  )
}

export default oberonTailwindLoader
