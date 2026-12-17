import { existsSync } from "fs"
import { mkdir, copyFile, rm } from "fs/promises"
import path from "path"

import fg from "fast-glob"
import walk from "ignore-walk"

export const generateTemplates = async () => {
  // Copy template files to the new directory
  const recipePath = path.join(import.meta.dirname, "..", "..", "..", "recipes")
  if (!existsSync(recipePath)) {
    console.error(`No recipe directory could be found at ${recipePath}.`)
    return
  }

  const pluginsPath = path.join(import.meta.dirname, "..", "plugins")
  const pluginsTargetPath = path.join(import.meta.dirname, "..", "dist", "plugins")
  if (!existsSync(pluginsPath)) {
    console.error(`No plugins directory could be found at ${pluginsPath}.`)
    return
  }

  const templatePath = path.join(import.meta.dirname, "..", "templates")
  const templateTargetPath = path.join(import.meta.dirname, "..", "dist", "templates")

  await rm(pluginsTargetPath, { recursive: true, force: true })
  await rm(templateTargetPath, { recursive: true, force: true })

  // https://github.com/puckeditor/puck/issues/1963
  await mkdir(path.join(import.meta.dirname, "..", "dist", "patches"), { recursive: true })
  await copyFile(
    path.join(import.meta.dirname, "..", "..", "..", "patches", "@puckeditor__core@0.24.3.patch"),
    path.join(import.meta.dirname, "..", "dist", "patches", "@puckeditor__core@0.24.3.patch"),
  )

  await mkdir(templatePath, { recursive: true })

  if (!existsSync(templatePath)) {
    console.error(`No template directory could be found at ${templateTargetPath}.`)
    return
  }

  const pluginsFiles = await fg("**/*", { cwd: pluginsPath, onlyFiles: true })

  for (const pluginsFile of pluginsFiles) {
    const filePath = path.join(pluginsPath, pluginsFile)

    const targetPath = filePath.replace(pluginsPath, pluginsTargetPath)

    await mkdir(path.dirname(targetPath), { recursive: true })

    await copyFile(filePath, targetPath)
  }

  // Copy recipe files
  const recipeFiles = await walk({
    path: recipePath,
    ignoreFiles: [".gitignore"],
  })

  let counter = 0

  for (const recipeFile of recipeFiles) {
    const filePath = path.join(recipePath, recipeFile)

    const targetPath = filePath.replace(recipePath, templateTargetPath)

    await mkdir(path.dirname(targetPath), { recursive: true })

    if (targetPath.indexOf(".gitignore") > -1) {
      // NPM ignores .gitignore during publish, so copy it with a different name.
      await copyFile(filePath, targetPath.replace(".gitignore", "gitignore"))
      counter += 1
      continue
    }

    await copyFile(filePath, targetPath)

    counter += 1
  }

  console.log(`Copied ${counter} files into generator!`)
}
