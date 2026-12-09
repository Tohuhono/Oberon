import { __unstable__loadDesignSystem } from "tailwindcss"

import { themeCss } from "./theme-css"

export type TailwindDesignSystem = Awaited<ReturnType<typeof __unstable__loadDesignSystem>>

const DEFAULT_CSS = `${themeCss}\n@tailwind utilities;\n`

let pendingDesignSystem: Promise<TailwindDesignSystem> | null = null

export async function loadDesignSystem(): Promise<TailwindDesignSystem> {
  if (!pendingDesignSystem) {
    pendingDesignSystem = __unstable__loadDesignSystem(DEFAULT_CSS).catch((error: unknown) => {
      pendingDesignSystem = null
      throw error
    })
  }

  return pendingDesignSystem
}
