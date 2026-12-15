import path from "node:path"

import { generateTailwindEntryModule } from "./resolve"

function oberonTailwindLoader(this: {
  resourcePath: string
  async: () => (error: Error | null, result?: string) => void
  getOptions: () => { css?: string }
  addDependency: (filePath: string) => void
}) {
  const callback = this.async()
  const { css } = this.getOptions()

  if (!css) {
    callback(new Error("@oberoncms/plugin-tailwind loader requires a `css` option"))
    return
  }

  generateTailwindEntryModule(css, {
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
