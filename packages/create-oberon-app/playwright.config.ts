import path from "node:path"

import { base, defineConfig } from "@dev/playwright"
import { authProject, authenticatedProject } from "@dev/playwright/projects"

import {
  NEXTJS_BASE_URL,
  readNextjsServerLogs,
  readTanstackServerLogs,
  TANSTACK_BASE_URL,
} from "./test/container"

const PLAYWRIGHT_CONTAINER_STATE_PATH = path.resolve(
  process.cwd(),
  ".playwright/container-state.json",
)
const NEXTJS_AUTH_STATE_PATH = path.resolve(process.cwd(), ".playwright/storage-state-nextjs.json")
const TANSTACK_AUTH_STATE_PATH = path.resolve(
  process.cwd(),
  ".playwright/storage-state-tanstack.json",
)

export default defineConfig({
  ...base,
  workers: process.env.CI ? 2 : 4,
  use: {
    ...base.use,
    containerStatePath: PLAYWRIGHT_CONTAINER_STATE_PATH,
    serverLog: {
      read: () => readNextjsServerLogs(),
    },
  },
  projects: [
    {
      name: "initialise-pod",
      testDir: "./test",
      grep: /@initialise-pod/u,
      teardown: "teardown-pod",
    },
    {
      name: "initialise-nextjs",
      testDir: "./test",
      grep: /@initialise-nextjs/u,
      dependencies: ["initialise-pod"],
    },
    {
      name: "verdaccio-nextjs",
      testDir: "./test",
      grep: /@verdaccio-nextjs/u,
      dependencies: ["initialise-nextjs"],
    },
    {
      name: "initialise-tanstack",
      testDir: "./test",
      grep: /@initialise-tanstack/u,
      dependencies: ["initialise-pod"],
    },
    {
      ...authProject,
      name: "auth-nextjs",
      dependencies: ["initialise-nextjs"],
      use: {
        baseURL: NEXTJS_BASE_URL,
        authStorageStatePath: NEXTJS_AUTH_STATE_PATH,
      },
    },
    {
      ...authenticatedProject,
      name: "nextjs",
      dependencies: ["auth-nextjs"],
      use: {
        baseURL: NEXTJS_BASE_URL,
        authStorageStatePath: NEXTJS_AUTH_STATE_PATH,
      },
    },
    {
      ...authProject,
      name: "auth-tanstack",
      dependencies: ["initialise-tanstack"],
      use: {
        baseURL: TANSTACK_BASE_URL,
        authStorageStatePath: TANSTACK_AUTH_STATE_PATH,
        serverLog: {
          read: () => readTanstackServerLogs(),
        },
      },
    },
    {
      ...authenticatedProject,
      name: "tanstack",
      dependencies: ["auth-tanstack"],
      use: {
        baseURL: TANSTACK_BASE_URL,
        authStorageStatePath: TANSTACK_AUTH_STATE_PATH,
        serverLog: {
          read: () => readTanstackServerLogs(),
        },
      },
    },
    {
      name: "teardown-pod",
      grep: /@teardown-pod/u,
    },
  ],
})
