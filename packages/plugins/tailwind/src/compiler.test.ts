import { describe, test, vi } from "@dev/vitest"

const tailwindEntry = [
  '@import "tailwindcss/theme" theme(reference);',
  '@import "tailwindcss/utilities";',
].join("\n")

const { compile: actualCompile } =
  await vi.importActual<typeof import("@tailwindcss/node")>("@tailwindcss/node")

let failNextBuild = false
let failNextCompile = false

const compileSpy = vi.fn(async (...args: Parameters<typeof actualCompile>) => {
  if (failNextCompile) {
    failNextCompile = false
    throw new Error("compile failure")
  }
  const compiler = await actualCompile(...args)
  const originalBuild = compiler.build.bind(compiler)
  return {
    ...compiler,
    build: (classes: string[]) => {
      if (failNextBuild) {
        failNextBuild = false
        throw new Error("build failure")
      }
      return originalBuild(classes)
    },
  }
})

vi.doMock("@tailwindcss/node", () => ({
  compile: compileSpy,
}))

const { createCssBuilder } = await import("./compiler")

async function compileFresh(classes: string[]) {
  const compiler = await actualCompile(tailwindEntry, {
    base: process.cwd(),
    onDependency() {},
  })
  return compiler.build(classes)
}

describe("tailwind compiler", { tags: ["ai", "issue-428"] }, () => {
  test("reuses the compiler across additive builds and matches a fresh compile byte-for-byte", async ({
    expect,
  }) => {
    const buildCss = createCssBuilder()
    compileSpy.mockClear()

    await buildCss(["underline"])
    expect(compileSpy).toHaveBeenCalledTimes(1)

    const grownCss = await buildCss(["md:grid", "p-1", "text-red-500", "underline"])
    expect(compileSpy).toHaveBeenCalledTimes(1)
    expect(grownCss).toBe(await compileFresh(["md:grid", "p-1", "text-red-500", "underline"]))
  })

  test("clears cached state on compile or build errors and recovers cleanly", async ({
    expect,
  }) => {
    const buildCss = createCssBuilder()
    await buildCss(["underline"])
    compileSpy.mockClear()

    failNextBuild = true
    await expect(buildCss(["italic", "underline"])).rejects.toThrow("build failure")
    expect(compileSpy).toHaveBeenCalledTimes(0)

    const recoveredAfterBuild = await buildCss(["italic", "underline"])
    expect(compileSpy).toHaveBeenCalledTimes(1)
    expect(recoveredAfterBuild).toBe(await compileFresh(["italic", "underline"]))

    const freshBuilder = createCssBuilder()
    compileSpy.mockClear()
    failNextCompile = true
    await expect(freshBuilder(["font-bold"])).rejects.toThrow("compile failure")
    compileSpy.mockClear()

    const recoveredAfterCompile = await freshBuilder(["font-bold"])
    expect(compileSpy).toHaveBeenCalledTimes(1)
    expect(recoveredAfterCompile).toBe(await compileFresh(["font-bold"]))
  })
})
