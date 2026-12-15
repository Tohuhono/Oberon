import type { compile } from "tailwindcss"

export type TailwindCompileModule = Awaited<
  ReturnType<NonNullable<NonNullable<Parameters<typeof compile>[1]>["loadModule"]>>
>["module"]

export type TailwindEntry = {
  css: string
  stylesheets: Record<string, { path: string; base: string; content: string }>
  modules: Record<string, { path: string; base: string; module: TailwindCompileModule }>
}

// Export a mutable object (not null) so Rolldown cannot constant-fold `tailwindEntry.css`
// away before Next.js Turbopack or Vite replaces this marker module at app build time.
export const tailwindEntry: TailwindEntry = {
  css: "",
  stylesheets: {},
  modules: {},
}
