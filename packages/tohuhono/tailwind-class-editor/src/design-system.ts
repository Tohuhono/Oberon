import { __unstable__loadDesignSystem } from "tailwindcss"

import { themeCss } from "./theme-css"

export type TailwindDesignSystem = Awaited<ReturnType<typeof __unstable__loadDesignSystem>>

const DEFAULT_CSS = `${themeCss}\n@tailwind utilities;\n`

let cachedDesignSystem: TailwindDesignSystem | null = null
let pendingDesignSystem: Promise<TailwindDesignSystem> | null = null

export function getDesignSystem(): TailwindDesignSystem | null {
  return cachedDesignSystem
}

export async function loadDesignSystem(): Promise<TailwindDesignSystem> {
  if (cachedDesignSystem) {
    return cachedDesignSystem
  }

  if (!pendingDesignSystem) {
    pendingDesignSystem = __unstable__loadDesignSystem(DEFAULT_CSS)
      .then((designSystem) => {
        cachedDesignSystem = designSystem
        return designSystem
      })
      .catch((error: unknown) => {
        pendingDesignSystem = null
        throw error
      })
  }

  return pendingDesignSystem
}
