import "server-cli-only"
import { defineConfig } from "@oberoncms/core"
import { mockPlugin } from "@oberoncms/core/adapter"
import { authPlugin } from "@oberoncms/core/auth"
import { plugin as developmentPlugin } from "@oberoncms/plugin-development"
import { plugin as tanstackPlugin } from "@oberoncms/plugin-tanstack"

import { clientConfig } from "./client.config"
import { plugin as vercelPlugin } from "./vercel"

export const config = defineConfig({
  client: clientConfig,
  plugins: [mockPlugin, developmentPlugin, tanstackPlugin, vercelPlugin, authPlugin],
})
