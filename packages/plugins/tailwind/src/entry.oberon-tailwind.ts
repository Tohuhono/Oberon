import type { compile } from "tailwindcss"

export type TailwindCompileModule = Awaited<
  ReturnType<NonNullable<NonNullable<Parameters<typeof compile>[1]>["loadModule"]>>
>["module"]

export type TailwindEntry = {
  css: string
  stylesheets: Record<string, { path: string; base: string; content: string }>
  modules: Record<string, { path: string; base: string; module: TailwindCompileModule }>
  isBundled: boolean
}

export const tailwindEntry: TailwindEntry = {
  css: "",
  stylesheets: {},
  modules: {},
  isBundled: false,
}
