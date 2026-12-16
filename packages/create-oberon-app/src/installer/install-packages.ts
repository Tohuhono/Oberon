import { execSync } from "child_process"
import { copyFile, mkdir, readFile, writeFile } from "fs/promises"
import path from "path"

import { z } from "zod"

import { Plugin } from "./install-adapter"

export const packageManagers = ["npm", "pnpm", "yarn"] as const
export type PackageManager = (typeof packageManagers)[number]
export const packageManagerChoices = [
  { title: "npm", value: "npm" },
  { title: "pnpm", value: "pnpm" },
  { title: "yarn", value: "yarn" },
]

const PackageJsonSchema = z.object({
  name: z.string().optional(),
  type: z.string().default("module"),
  imports: z.record(z.string(), z.unknown()).optional(),
  scripts: z.record(z.string(), z.string()).default({}),
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
  pnpm: z.record(z.string(), z.unknown()).optional(),
})

function parsePackageJson(rawPackageJson: string) {
  const parsed = PackageJsonSchema.parse(JSON.parse(rawPackageJson))

  return {
    name: parsed.name,
    version: "0.0.1",
    private: true,
    type: parsed.type,
    imports: parsed.imports,
    scripts: parsed.scripts,
    dependencies: parsed.dependencies,
    devDependencies: parsed.devDependencies,
    pnpm: parsed.pnpm,
  }
}

async function updatePackageJson(appName: string, appPath: string) {
  const packageFilePath = path.join(appPath, "./package.json")

  const packageJson = parsePackageJson(await readFile(packageFilePath, "utf-8"))

  const workspaceDeps: string[] = []
  const dependencies = { ...packageJson.dependencies }

  for (const dependancy in dependencies) {
    if (dependencies[dependancy]?.startsWith("workspace")) {
      workspaceDeps.push(dependancy)
      // oxlint-disable-next-line @typescript/no-dynamic-delete
      delete dependencies[dependancy]
    }
  }

  const devDependencies = { ...packageJson.devDependencies }
  const workspaceDevDeps: string[] = []

  for (const dependancy in devDependencies) {
    if (devDependencies[dependancy]?.startsWith("workspace")) {
      workspaceDevDeps.push(dependancy)
      // oxlint-disable-next-line @typescript/no-dynamic-delete
      delete devDependencies[dependancy]
    }
  }

  await writeFile(
    packageFilePath,
    JSON.stringify({
      ...packageJson,
      name: appName,
      dependencies,
      devDependencies,
    }),
  )

  return { workspaceDeps, workspaceDevDeps }
}

export async function installPackages({
  packageManager,
  appPath,
  appName,
  plugins,
}: {
  packageManager: PackageManager
  appPath: string
  appName: string
  plugins: Plugin[]
}) {
  /*
   * Adjust package.json
   */
  const { workspaceDeps, workspaceDevDeps } = await updatePackageJson(appName, appPath)

  const pluginDependencies = plugins.flatMap(({ packageName, dependencies = [] }) => [
    ...dependencies,
    ...(packageName ? [packageName] : []),
  ])

  const dependencies = [...workspaceDeps, ...pluginDependencies]
  const devDependencies = workspaceDevDeps

  // https://github.com/tursodatabase/libsql-client-ts/issues/74
  if (packageManager === "pnpm") {
    await writeFile(
      path.join(appPath, "./.npmrc"),
      `
# https://github.com/tursodatabase/libsql-client-ts/issues/74
shamefully-hoist=true
`,
    )
    // https://github.com/puckeditor/puck/issues/1963
    await mkdir(path.join(appPath, "patches"), { recursive: true })
    await copyFile(
      path.join(import.meta.dirname, "..", "patches", "@puckeditor__core@0.24.3.patch"),
      path.join(appPath, "patches", "@puckeditor__core@0.24.3.patch"),
    )
    await writeFile(
      path.join(appPath, "pnpm-workspace.yaml"),
      `patchedDependencies:\n  "@puckeditor/core@0.24.3": patches/@puckeditor__core@0.24.3.patch\n`,
    )
  } else {
    // https://github.com/puckeditor/puck/issues/1963
    const clientConfigPath = path.join(appPath, "oberon", "client.config.tsx")
    const clientConfig = await readFile(clientConfigPath, "utf-8")
    await writeFile(
      clientConfigPath,
      clientConfig.replace(
        "version: 1,",
        "version: 1,\n  fieldTransforms: { richtext: undefined },",
      ),
    )
  }

  if (!dependencies.length && !devDependencies.length) {
    execSync(`${packageManager} install`, { cwd: appPath, stdio: "inherit" })
    return
  }

  if (dependencies.length) {
    execSync(`${packageManager} install ${dependencies.join(" ")}`, {
      cwd: appPath,
      stdio: "inherit",
    })
  }

  if (devDependencies.length) {
    execSync(`${packageManager} install --save-dev ${devDependencies.join(" ")}`, {
      cwd: appPath,
      stdio: "inherit",
    })
  }
}
