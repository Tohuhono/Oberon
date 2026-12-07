"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Input } from "@tohuhono/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@tohuhono/ui/select"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { useAsyncAction } from "../../hooks/use-async-action"
import { useOberonActions, useOberonNavigation } from "../../hooks/use-oberon"
import {
  PagePathSchema,
  type OberonPageMeta,
  type OberonRelease,
  type OberonReleaseEntry,
  type OberonSharedComponentRecord,
} from "../../lib/dtd"
import { getSharedComponentTitle } from "../../lib/shared-components"
import { parsePagePath } from "../../lib/utils"

const PUBLICATION_ACTION_LABELS = {
  publish: "Publish latest",
  unpublish: "Unpublish",
  none: "No publication change",
} as const

const StageEntrySchema = z
  .object({
    componentKey: z.string().min(1),
    publicationAction: z.enum(["publish", "unpublish", "none"]),
    stagedPath: z.union([z.literal(""), PagePathSchema]),
  })
  .superRefine((value, ctx) => {
    if (value.publicationAction === "none" && !value.stagedPath) {
      ctx.addIssue({
        code: "custom",
        path: ["stagedPath"],
        message: "Select a publish/unpublish action or enter a new path",
      })
    }
  })

function useReleaseEntryForm({
  release,
  pages,
  sharedComponents,
  pagesByKey,
  sharedByKey,
}: {
  release: OberonRelease
  pages: OberonPageMeta[]
  sharedComponents: OberonSharedComponentRecord[]
  pagesByKey: Map<string, OberonPageMeta>
  sharedByKey: Map<string, OberonSharedComponentRecord>
}) {
  const { updateRelease } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const { isPending, run } = useAsyncAction()

  const fallbackKey = pages[0]?.key ?? sharedComponents[0]?.key ?? ""
  const form = useForm<z.infer<typeof StageEntrySchema>>({
    resolver: zodResolver(StageEntrySchema),
    defaultValues: {
      componentKey: fallbackKey,
      publicationAction: "publish",
      stagedPath: "",
    },
  })

  const watchedKey = useWatch({ control: form.control, name: "componentKey" })
  const effectiveKey =
    pagesByKey.has(watchedKey) || sharedByKey.has(watchedKey) ? watchedKey : fallbackKey
  const selectedPage = pagesByKey.get(effectiveKey)

  const getOptionLabel = (key: string) => {
    const page = pagesByKey.get(key)
    if (page) return `Page: ${page.path}`
    const shared = sharedByKey.get(key)
    if (shared) return `Shared: ${getSharedComponentTitle(shared.data, shared.key)}`
    return key
  }

  const onSubmit = form.handleSubmit((values) => {
    const key =
      pagesByKey.has(values.componentKey) || sharedByKey.has(values.componentKey)
        ? values.componentKey
        : fallbackKey
    const page = pagesByKey.get(key)
    const component = page ?? sharedByKey.get(key)
    if (!component) return

    const nextEntry: OberonReleaseEntry = {}
    if (values.publicationAction === "publish") {
      nextEntry.publication = {
        action: "publish",
        revisionId: component.latestRevisionId,
      }
    } else if (values.publicationAction === "unpublish") {
      nextEntry.publication = { action: "unpublish" }
    }

    if (page && values.stagedPath) {
      nextEntry.path = values.stagedPath
    }

    if (!nextEntry.publication && !nextEntry.path) {
      form.setError("stagedPath", {
        message: "Select a publish/unpublish action or enter a new path",
      })
      return
    }

    run(async () => {
      await updateRelease({
        id: release.id,
        entries: {
          ...release.entries,
          [component.key]: nextEntry,
        },
      })
      form.setValue("stagedPath", "")
      refresh()
    })
  })

  return {
    form,
    isPending,
    effectiveKey,
    selectedPage,
    getOptionLabel,
    onSubmit,
  }
}

export function ReleaseEntryForm({
  release,
  pages,
  sharedComponents,
  pagesByKey,
  sharedByKey,
}: {
  release: OberonRelease
  pages: OberonPageMeta[]
  sharedComponents: OberonSharedComponentRecord[]
  pagesByKey: Map<string, OberonPageMeta>
  sharedByKey: Map<string, OberonSharedComponentRecord>
}) {
  const { form, isPending, effectiveKey, selectedPage, getOptionLabel, onSubmit } =
    useReleaseEntryForm({ release, pages, sharedComponents, pagesByKey, sharedByKey })

  return (
    <div className="space-y-2 rounded border border-dashed p-3">
      <div className="text-sm font-medium">Stage a Component change</div>
      <Form {...form}>
        <form onSubmit={onSubmit} className="space-y-2">
          <div className="flex flex-wrap items-start gap-2">
            <FormField
              control={form.control}
              name="componentKey"
              render={({ field }) => (
                <FormItem>
                  <Select
                    value={effectiveKey}
                    onValueChange={(value) => {
                      if (!value) return
                      field.onChange(value)
                      form.setValue("stagedPath", "")
                      form.clearErrors("stagedPath")
                    }}
                  >
                    <FormControl>
                      <SelectTrigger
                        aria-label={`Select component for ${release.title}`}
                        className="w-auto min-w-44"
                      >
                        <SelectValue>{getOptionLabel(effectiveKey)}</SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {pages.map((page) => (
                        <SelectItem key={page.key} value={page.key}>
                          Page: {page.path}
                        </SelectItem>
                      ))}
                      {sharedComponents.map((shared) => (
                        <SelectItem key={shared.key} value={shared.key}>
                          Shared: {getSharedComponentTitle(shared.data, shared.key)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="publicationAction"
              render={({ field }) => (
                <FormItem>
                  <Select
                    value={field.value}
                    onValueChange={(value) => {
                      if (value === "none" || value === "publish" || value === "unpublish") {
                        field.onChange(value)
                      }
                    }}
                  >
                    <FormControl>
                      <SelectTrigger
                        aria-label={`Publication action for ${release.title}`}
                        className="w-auto min-w-40"
                      >
                        <SelectValue>{PUBLICATION_ACTION_LABELS[field.value]}</SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="publish">Publish latest</SelectItem>
                      <SelectItem value="unpublish">Unpublish</SelectItem>
                      <SelectItem value="none">No publication change</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
            {selectedPage && (
              <FormField
                control={form.control}
                name="stagedPath"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        aria-label={`Staged path for ${release.title}`}
                        placeholder="Optional new path (e.g. /new-url)"
                        className="max-w-xs"
                        {...field}
                        onChange={(e) => {
                          form.setValue("stagedPath", parsePagePath(e.currentTarget.value))
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <Button type="submit" size="sm" variant="outline" disabled={isPending}>
              Stage change
            </Button>
          </div>
          {!selectedPage && form.formState.errors.stagedPath?.message && (
            <p role="alert" className="text-xs text-destructive">
              {form.formState.errors.stagedPath.message}
            </p>
          )}
        </form>
      </Form>
    </div>
  )
}
