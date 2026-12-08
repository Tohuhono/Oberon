import { randomUUID } from "crypto"

import {
  ComponentRecordSchema,
  JsonValueSchema,
  PageMappingSchema,
  PublishedComponentSchema,
  ReleaseSchema,
  ResponseError,
  RevisionSchema,
  UserSchema,
  type ComponentType,
  type OberonDatabaseHooks,
  type OberonRelease,
  type OberonReleaseEntry,
  type PageData,
} from "@oberoncms/core"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { and, desc, eq } from "drizzle-orm"
import { z } from "zod"

import type { DatabaseClient } from "./client"
import * as schema from "./schema"
import { components, images, kv, pages, releases, revisions, site, user } from "./schema"

export const getDatabaseAdapter = (db: () => DatabaseClient): OberonDatabaseHooks => {
  let txChain: Promise<unknown> = Promise.resolve()
  const transaction = <T>(
    fn: Parameters<DatabaseClient["transaction"]>[0] extends (tx: infer TTx) => unknown
      ? (tx: TTx) => Promise<T>
      : never,
  ): Promise<T> => {
    const next = txChain.then(() => db().transaction(fn))
    txChain = next.catch(() => {})
    return next
  }

  return {
    getAuthDatabase: () => () =>
      drizzleAdapter(db(), {
        provider: "sqlite",
        schema,
      }),
    getSite: () => async () => {
      const result = await db()
        .select({
          version: site.version,
          components: site.components,
          updatedAt: site.updatedAt,
          updatedBy: site.updatedBy,
        })
        .from(site)
        .where(eq(site.id, 1))
        .execute()
      return result[0]
    },
    updateSite:
      () =>
      async ({ version, components: componentVersions, updatedAt, updatedBy }) => {
        await db()
          .insert(site)
          .values({ id: 1, version, components: componentVersions, updatedAt, updatedBy })
          .onConflictDoUpdate({
            target: site.id,
            set: { version, components: componentVersions, updatedAt, updatedBy },
          })
          .execute()
      },
    addImage: () => async (image) => {
      await db().insert(images).values(image).execute()
    },
    deleteImage:
      () =>
      async ({ key }) => {
        await db().delete(images).where(eq(images.key, key)).execute()
      },
    getAllImages: () => async () => {
      return await db()
        .select({
          key: images.key,
          alt: images.alt,
          url: images.url,
          size: images.size,
          height: images.height,
          width: images.width,
          updatedAt: images.updatedAt,
          updatedBy: images.updatedBy,
        })
        .from(images)
        .execute()
    },
    getPageByPath:
      () =>
      async ({ path }) => {
        const [row] = await db().select().from(pages).where(eq(pages.path, path)).execute()
        return row ? PageMappingSchema.parse(row) : null
      },
    listPages: () => async () => {
      const rows = await db().select().from(pages).execute()
      return rows.map((row) => PageMappingSchema.parse(row))
    },
    renamePage:
      () =>
      async ({ oldPath, newPath }) => {
        return transaction(async (tx) => {
          const [existing] = await tx.select().from(pages).where(eq(pages.path, oldPath)).execute()
          if (!existing) {
            throw new ResponseError(`Page not found: ${oldPath}`)
          }
          if (oldPath === newPath) {
            return PageMappingSchema.parse(existing)
          }
          const [conflict] = await tx.select().from(pages).where(eq(pages.path, newPath)).execute()
          if (conflict) {
            throw new ResponseError(`A Page already exists at path ${newPath}`)
          }
          await tx.delete(pages).where(eq(pages.path, oldPath)).execute()
          await tx
            .insert(pages)
            .values({ path: newPath, componentKey: existing.componentKey })
            .execute()
          return { path: newPath, componentKey: existing.componentKey }
        })
      },
    createComponent:
      () =>
      async ({ key, type, revisionId, data, path, publish = false, createdAt, createdBy }) => {
        return transaction(async (tx) => {
          const [existingComponent] = await tx
            .select({ key: components.key })
            .from(components)
            .where(eq(components.key, key))
            .execute()
          if (existingComponent) {
            throw new ResponseError(`A Component with key ${key} already exists`)
          }

          if (type === "page") {
            if (!path) {
              throw new ResponseError("A Page requires a path")
            }
            const [existingPage] = await tx
              .select()
              .from(pages)
              .where(eq(pages.path, path))
              .execute()
            if (existingPage) {
              throw new ResponseError(`A Page already exists at path ${path}`)
            }
            await tx.insert(pages).values({ path, componentKey: key }).execute()
          }

          await tx
            .insert(revisions)
            .values({
              componentKey: key,
              revisionId,
              data,
              createdAt,
              createdBy,
            })
            .execute()

          const record = {
            key,
            type,
            latestRevisionId: revisionId,
            publishedRevisionId: publish ? revisionId : null,
            publishedData: publish ? data : null,
            updatedAt: createdAt,
            updatedBy: createdBy,
            publishedAt: publish ? createdAt : null,
            publishedBy: publish ? createdBy : null,
          }

          await tx.insert(components).values(record).execute()
          return record
        })
      },
    getComponent:
      () =>
      async ({ key }) => {
        const [result] = await db()
          .select()
          .from(components)
          .where(eq(components.key, key))
          .execute()
        return result ? ComponentRecordSchema.parse(result) : null
      },
    getPublishedComponent:
      () =>
      async ({ key }) => {
        const [result] = await db()
          .select({
            key: components.key,
            type: components.type,
            publishedRevisionId: components.publishedRevisionId,
            publishedData: components.publishedData,
            publishedAt: components.publishedAt,
            publishedBy: components.publishedBy,
          })
          .from(components)
          .where(eq(components.key, key))
          .execute()

        if (!result || !result.publishedRevisionId || !result.publishedData) {
          return null
        }
        return PublishedComponentSchema.parse(result)
      },
    listComponents: () => async (type) => {
      return await db()
        .select({
          key: components.key,
          type: components.type,
          latestRevisionId: components.latestRevisionId,
          publishedRevisionId: components.publishedRevisionId,
          updatedAt: components.updatedAt,
          updatedBy: components.updatedBy,
          publishedAt: components.publishedAt,
          publishedBy: components.publishedBy,
        })
        .from(components)
        .where(type ? eq(components.type, type) : undefined)
        .execute()
    },
    saveRevision:
      () =>
      async ({ componentKey, revisionId, data, createdAt, createdBy }) => {
        return transaction(async (tx) => {
          const [existing] = await tx
            .select({ key: components.key })
            .from(components)
            .where(eq(components.key, componentKey))
            .execute()
          if (!existing) {
            throw new ResponseError(`Component not found: ${componentKey}`)
          }

          const revision = {
            componentKey,
            revisionId,
            data,
            createdAt,
            createdBy,
          }
          await tx.insert(revisions).values(revision).execute()
          await tx
            .update(components)
            .set({
              latestRevisionId: revisionId,
              updatedAt: createdAt,
              updatedBy: createdBy,
            })
            .where(eq(components.key, componentKey))
            .execute()

          return revision
        })
      },
    publishComponent:
      () =>
      async ({ key, revisionId, publishedAt, publishedBy }) => {
        return transaction(async (tx) => {
          const [component] = await tx
            .select({ key: components.key, type: components.type })
            .from(components)
            .where(eq(components.key, key))
            .execute()
          if (!component) {
            throw new ResponseError(`Component not found: ${key}`)
          }

          const [revision] = await tx
            .select()
            .from(revisions)
            .where(and(eq(revisions.componentKey, key), eq(revisions.revisionId, revisionId)))
            .execute()
          if (!revision) {
            throw new ResponseError(`Revision not found: ${revisionId}`)
          }

          await tx
            .update(components)
            .set({
              publishedRevisionId: revisionId,
              publishedData: revision.data,
              publishedAt,
              publishedBy,
            })
            .where(eq(components.key, key))
            .execute()

          return PublishedComponentSchema.parse({
            key: component.key,
            type: component.type,
            publishedRevisionId: revisionId,
            publishedData: revision.data,
            publishedAt,
            publishedBy,
          })
        })
      },
    unpublishComponent:
      () =>
      async ({ key, updatedAt, updatedBy }) => {
        const [updated] = await db()
          .update(components)
          .set({
            publishedRevisionId: null,
            publishedData: null,
            publishedAt: null,
            publishedBy: null,
            updatedAt,
            updatedBy,
          })
          .where(eq(components.key, key))
          .returning({ key: components.key })
          .execute()
        if (!updated) {
          throw new ResponseError(`Component not found: ${key}`)
        }
      },
    deleteComponent:
      () =>
      async ({ key }) => {
        await transaction(async (tx) => {
          await tx.delete(pages).where(eq(pages.componentKey, key)).execute()
          await tx.delete(revisions).where(eq(revisions.componentKey, key)).execute()
          await tx.delete(components).where(eq(components.key, key)).execute()
        })
      },
    getRevision:
      () =>
      async ({ componentKey, revisionId }) => {
        const [result] = await db()
          .select()
          .from(revisions)
          .where(
            and(eq(revisions.componentKey, componentKey), eq(revisions.revisionId, revisionId)),
          )
          .execute()
        return result ? RevisionSchema.parse(result) : null
      },
    listRevisions:
      () =>
      async ({ componentKey }) => {
        return await db()
          .select({
            componentKey: revisions.componentKey,
            revisionId: revisions.revisionId,
            createdAt: revisions.createdAt,
            createdBy: revisions.createdBy,
          })
          .from(revisions)
          .where(eq(revisions.componentKey, componentKey))
          .orderBy(desc(revisions.revisionId))
          .execute()
      },
    createRelease: () => async (release) => {
      await db().insert(releases).values(release).execute()
      return release
    },
    getRelease:
      () =>
      async ({ id }) => {
        const [result] = await db().select().from(releases).where(eq(releases.id, id)).execute()
        return result ? ReleaseSchema.parse(result) : null
      },
    listReleases: () => async () => {
      const rows = await db().select().from(releases).orderBy(desc(releases.id)).execute()
      return rows.map((row) => ReleaseSchema.parse(row))
    },
    updateRelease:
      () =>
      async ({ id, title, entries, updatedAt, updatedBy }) => {
        return transaction(async (tx) => {
          const [existingRow] = await tx
            .select()
            .from(releases)
            .where(eq(releases.id, id))
            .execute()
          if (!existingRow) {
            throw new ResponseError(`Release not found: ${id}`)
          }
          const existing = ReleaseSchema.parse(existingRow)
          if (existing.status !== "open") {
            throw new ResponseError("Published Releases cannot be modified")
          }
          const next: OberonRelease = {
            ...existing,
            title: title ?? existing.title,
            entries: entries ?? existing.entries,
            updatedAt,
            updatedBy,
          }
          await tx
            .update(releases)
            .set({
              title: next.title,
              entries: next.entries,
              updatedAt,
              updatedBy,
            })
            .where(eq(releases.id, id))
            .execute()
          return next
        })
      },
    deleteRelease:
      () =>
      async ({ id }) => {
        await transaction(async (tx) => {
          const [existing] = await tx.select().from(releases).where(eq(releases.id, id)).execute()
          if (!existing) return
          if (existing.status !== "open") {
            throw new ResponseError("Published Releases cannot be deleted")
          }
          await tx.delete(releases).where(eq(releases.id, id)).execute()
        })
      },
    publishRelease:
      () =>
      async ({ id, publishedAt, publishedBy }) => {
        return transaction(async (tx) => {
          const [existingRow] = await tx
            .select()
            .from(releases)
            .where(eq(releases.id, id))
            .execute()
          if (!existingRow) {
            throw new ResponseError(`Release not found: ${id}`)
          }
          const existing = ReleaseSchema.parse(existingRow)
          if (existing.status !== "open") {
            throw new ResponseError("Release is already published")
          }

          const publishedComponents: Array<{ key: string; type: ComponentType; data: PageData }> =
            []
          const unpublishedComponents: Array<{ key: string; type: ComponentType }> = []
          const pendingRenames: Array<{ componentKey: string; oldPath: string; newPath: string }> =
            []
          const retainedEntries: Record<string, OberonReleaseEntry> = {}

          const allPages = await tx.select().from(pages).execute()
          const pathByComponentKey = new Map(allPages.map((p) => [p.componentKey, p.path]))
          const componentKeyByPath = new Map(allPages.map((p) => [p.path, p.componentKey]))

          for (const [componentKey, entry] of Object.entries(existing.entries)) {
            const [component] = await tx
              .select({ key: components.key, type: components.type })
              .from(components)
              .where(eq(components.key, componentKey))
              .execute()

            if (!component) {
              continue
            }

            retainedEntries[componentKey] = entry

            if (entry.publication?.action === "publish") {
              const [revision] = await tx
                .select()
                .from(revisions)
                .where(
                  and(
                    eq(revisions.componentKey, componentKey),
                    eq(revisions.revisionId, entry.publication.revisionId),
                  ),
                )
                .execute()
              if (!revision) {
                throw new ResponseError(
                  `Revision ${entry.publication.revisionId} not found for Component ${componentKey}`,
                )
              }

              await tx
                .update(components)
                .set({
                  publishedRevisionId: revision.revisionId,
                  publishedData: revision.data,
                  publishedAt,
                  publishedBy,
                })
                .where(eq(components.key, componentKey))
                .execute()

              publishedComponents.push({
                key: componentKey,
                type: component.type,
                data: revision.data,
              })
            } else if (entry.publication?.action === "unpublish") {
              await tx
                .update(components)
                .set({
                  publishedRevisionId: null,
                  publishedData: null,
                  publishedAt: null,
                  publishedBy: null,
                  updatedAt: publishedAt,
                  updatedBy: publishedBy,
                })
                .where(eq(components.key, componentKey))
                .execute()

              unpublishedComponents.push({
                key: componentKey,
                type: component.type,
              })
            }

            if (entry.path && component.type === "page") {
              const oldPath = pathByComponentKey.get(componentKey)
              if (oldPath && oldPath !== entry.path) {
                pendingRenames.push({ componentKey, oldPath, newPath: entry.path })
              }
            }
          }

          if (pendingRenames.length > 0) {
            const vacatedPaths = new Set(pendingRenames.map((r) => r.oldPath))
            const claimedPaths = new Set<string>()

            for (const rename of pendingRenames) {
              if (claimedPaths.has(rename.newPath)) {
                throw new ResponseError(`Conflicting Page path in Release: ${rename.newPath}`)
              }
              claimedPaths.add(rename.newPath)

              const occupant = componentKeyByPath.get(rename.newPath)
              if (
                occupant &&
                occupant !== rename.componentKey &&
                !vacatedPaths.has(rename.newPath)
              ) {
                throw new ResponseError(`A Page already exists at path ${rename.newPath}`)
              }
            }

            for (const rename of pendingRenames) {
              await tx.delete(pages).where(eq(pages.path, rename.oldPath)).execute()
            }
            for (const rename of pendingRenames) {
              await tx
                .insert(pages)
                .values({ path: rename.newPath, componentKey: rename.componentKey })
                .execute()
            }
          }

          const publishedRelease: OberonRelease = {
            ...existing,
            status: "published",
            previewSecret: null,
            entries: retainedEntries,
            updatedAt: publishedAt,
            updatedBy: publishedBy,
            publishedAt,
            publishedBy,
          }

          await tx
            .update(releases)
            .set({
              status: "published",
              previewSecret: null,
              entries: retainedEntries,
              updatedAt: publishedAt,
              updatedBy: publishedBy,
              publishedAt,
              publishedBy,
            })
            .where(eq(releases.id, id))
            .execute()

          return {
            release: publishedRelease,
            publishedComponents,
            unpublishedComponents,
            renamedPages: pendingRenames,
          }
        })
      },
    deleteKV:
      () =>
      async ({ namespace, key }) => {
        await db()
          .delete(kv)
          .where(and(eq(kv.namespace, namespace), eq(kv.key, key)))
          .execute()
      },
    getKV:
      () =>
      async ({ namespace, key }) => {
        const result = await db()
          .select({ value: kv.value })
          .from(kv)
          .where(and(eq(kv.namespace, namespace), eq(kv.key, key)))
          .execute()

        const value = result[0]?.value

        return value === undefined ? null : JsonValueSchema.parse(value)
      },
    putKV:
      () =>
      async ({ namespace, key, value }) => {
        await db()
          .insert(kv)
          .values({ namespace, key, value })
          .onConflictDoUpdate({
            target: [kv.namespace, kv.key],
            set: { value },
          })
          .execute()
      },
    getAllUsers: () => async () => {
      return z
        .array(UserSchema)
        .parse(
          await db()
            .select({ id: user.id, email: user.email, role: user.role })
            .from(user)
            .execute(),
        )
    },
    addUser:
      () =>
      async ({ email, role }) => {
        return UserSchema.parse(
          await db()
            .insert(user)
            .values({
              id: randomUUID(),
              name: email,
              email,
              role,
            })
            .returning()
            .get(),
        )
      },
    deleteUser:
      () =>
      async ({ id }) => {
        await db().delete(user).where(eq(user.id, id)).returning().get()
      },
    changeRole:
      () =>
      async ({ role, id }) => {
        await db().update(user).set({ role }).where(eq(user.id, id)).execute()
      },
  }
}
