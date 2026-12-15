#!/usr/bin/env tsx

import { randomBytes, randomUUID } from "node:crypto"
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { resolve } from "path"

import { rimraf } from "rimraf"

import { runTurboLog, runTurboStream } from "./turbo-log.ts"

const [action, ...args] = globalThis.process.argv.slice(2)

function getTurboEnv() {
  if (process.env.VERCEL) return undefined

  return {
    ...process.env,
    USE_DEVELOPMENT_DATABASE: process.env.USE_DEVELOPMENT_DATABASE || "true",
    USE_DEVELOPMENT_SEND: process.env.USE_DEVELOPMENT_SEND || "true",
    MASTER_EMAIL: process.env.MASTER_EMAIL || "test@tohuhono.com",
    AUTH_SECRET: process.env.AUTH_SECRET || randomBytes(32).toString("hex"),
  }
}

switch (action) {
  case "turbo": {
    runTurboStream(args, getTurboEnv())
    break
  }
  case "turbo:quiet": {
    runTurboLog(args, getTurboEnv())
    break
  }
  case "clean:db": {
    for (const root of ["./apps", "./recipes"]) {
      for (const entry of await readdir(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue

        const workspaceDir = resolve(root, entry.name)
        const pkg = JSON.parse(await readFile(resolve(workspaceDir, "package.json"), "utf8"))
        if (!pkg.scripts?.prebuild) continue

        const database = resolve(workspaceDir, ".oberon/db/oberon.db")

        console.warn(`Reset development database in ${workspaceDir}`)
        await rimraf([
          database,
          `${database}-wal`,
          `${database}-shm`,
          `${database}-journal`,
          resolve(workspaceDir, ".next/cache/fetch-cache"),
        ])
        await mkdir(resolve(workspaceDir, ".oberon"), { recursive: true })
        await writeFile(resolve(workspaceDir, ".oberon/db-reset"), randomUUID())
      }
    }
    break
  }
  case "clean": {
    const [filter, value] = args
    const WITH = filter === "--with" && value
    const ONLY = filter === "--only" && value

    const dirs = ONLY
      ? [ONLY]
      : [
          "./dist",
          "./.next",
          "./.oberon",
          "./.turbo",
          "./.rollup.cache",
          "./.vercel",
          "./.playwright",
          "./tsconfig.tsbuildinfo",
          "./next-env.d.ts",
          ...(WITH ? [WITH] : []),
        ]

    globalThis.console.warn(`rm [${dirs}] in ${resolve()}`)

    await rimraf(dirs)
    break
  }
  default: {
    console.log("Unknown action")
    process.exit(1)
  }
}
