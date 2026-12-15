import type { compile } from "tailwindcss"

import { tailwindLookupKey } from "./lookup-key"
import { themeCss } from "./theme-css"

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
  css: [
    '@import "tailwindcss/theme" theme(reference);',
    "@layer utilities {",
    "  @tailwind utilities;",
    "}",
  ].join("\n"),
  stylesheets: {
    [tailwindLookupKey("", "tailwindcss/theme")]: {
      path: "tailwindcss/theme",
      base: "",
      content: themeCss,
    },
  },
  modules: {},
  isBundled: false,
}
