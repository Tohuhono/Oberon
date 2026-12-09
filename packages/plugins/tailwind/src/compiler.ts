import "server-cli-only"
import { compile } from "@tailwindcss/node"

const tailwindEntry = [
  '@import "tailwindcss/theme" theme(reference);',
  '@import "tailwindcss/utilities";',
].join("\n")

export function createCssBuilder() {
  let cachedCompiler: Awaited<ReturnType<typeof compile>> | null = null

  return async function buildCss(classes: string[]) {
    try {
      const compiler =
        cachedCompiler ??
        (await compile(tailwindEntry, {
          base: process.cwd(),
          onDependency() {},
        }))

      const css = compiler.build(classes)
      cachedCompiler = compiler
      return css
    } catch (error) {
      cachedCompiler = null
      throw error
    }
  }
}
