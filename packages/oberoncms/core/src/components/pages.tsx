"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { toast } from "@tohuhono/ui/toast"
import { useOptimistic, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import type { z } from "zod"

import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import { AddPageSchema, PagePathSchema, type OberonPageMapping } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { parsePagePath } from "../lib/utils"
import { ConfirmDialog } from "./confirm-dialog"

type PageListItem = OberonPageMapping | { path: string; pending: true; componentKey?: string }

function copyPath(optimisticPages: PageListItem[], path: string) {
  let iterator = 0
  let newPath = `${path}_copy`

  while (optimisticPages.some((page) => page.path === newPath)) {
    newPath = `${path}_copy_${++iterator}`
  }

  return newPath
}

function useOberonPages() {
  const client = useQueryClient()
  const list = useQuery(rpc.listPages.queryOptions({ gcTime: 0 }))
  const pagesQuery = { queryKey: rpc.listPages.queryKey() }
  const form = useForm<z.infer<typeof AddPageSchema>>({
    resolver: zodResolver(AddPageSchema),
    defaultValues: { path: "" },
  })
  const add = useMutation(
    rpc.addPage.mutationOptions({
      onSuccess: async () => {
        form.reset()
        try {
          await client.invalidateQueries(pagesQuery, { throwOnError: true })
        } catch {
          form.setError("root.refresh", { message: "Page saved. Could not refresh Pages." })
        }
      },
      onError: (error) => form.setError("path", { message: error.message }),
    }),
  )

  const { deleteComponent, addComponent, getComponent, getRevision, renamePage } =
    useOberonActions()
  const [optimisticPages, optimisticPageUpdate] = useOptimistic<PageListItem[]>(list.data ?? [])
  const [isPending, startTransition] = useTransition()
  const pages: PageListItem[] = add.isPending
    ? [
        ...optimisticPages.filter((page) => page.path !== add.variables.path),
        { path: add.variables.path, pending: true },
      ]
    : optimisticPages

  return {
    form,
    list,
    addPage: form.handleSubmit((data) => add.mutate(data)),
    retry: async () => {
      const result = await list.refetch()
      if (result.isSuccess) form.clearErrors("root.refresh")
    },
    pages,
    isPending: isPending || add.isPending || !list.isSuccess,
    copyPage: (source: OberonPageMapping) => {
      startTransition(async () => {
        const newPath = copyPath(pages, source.path)
        optimisticPageUpdate([...optimisticPages, { path: newPath, pending: true }])
        const component = await getComponent({ key: source.componentKey })
        const revision =
          component &&
          (await getRevision({
            componentKey: source.componentKey,
            revisionId: component.latestRevisionId,
          }))
        if (!revision) {
          toast({
            variant: "destructive",
            title: "Could not copy the Page. The source Page or Revision is missing.",
          })
          return
        }
        await addComponent({ path: newPath, type: "page", data: revision.data })
        await client.invalidateQueries(pagesQuery)
      })
    },
    renamePage: (target: OberonPageMapping, newPath: string) => {
      startTransition(async () => {
        optimisticPageUpdate(
          optimisticPages.map((page) =>
            page.componentKey === target.componentKey
              ? { ...page, path: newPath, pending: true }
              : page,
          ),
        )
        await renamePage({ oldPath: target.path, newPath })
        await client.invalidateQueries(pagesQuery)
      })
    },
    deletePage: (target: OberonPageMapping) => {
      startTransition(async () => {
        optimisticPageUpdate(
          optimisticPages.map((page) =>
            page.componentKey === target.componentKey ? { ...page, pending: true } : page,
          ),
        )
        await deleteComponent({ key: target.componentKey })
        clearLocalData(target.componentKey)
        clearLocalData(target.path)
        await client.invalidateQueries(pagesQuery)
      })
    },
  }
}

function useInlinePageRename(path: string, onRename: (newPath: string) => void) {
  const [isEditing, setIsEditing] = useState(false)
  const [draftPath, setDraftPath] = useState(path)
  const [error, setError] = useState<string | null>(null)

  const startEditing = () => {
    setDraftPath(path)
    setError(null)
    setIsEditing(true)
  }

  const cancel = () => {
    setIsEditing(false)
    setDraftPath(path)
    setError(null)
  }

  const commit = () => {
    if (!isEditing) return
    if (draftPath === path) {
      cancel()
      return
    }
    const parsed = PagePathSchema.safeParse(draftPath)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid page path")
      return
    }
    setIsEditing(false)
    setError(null)
    onRename(parsed.data)
  }

  return {
    isEditing,
    draftPath,
    error,
    startEditing,
    cancel,
    commit,
    updateDraft: (value: string) => {
      setDraftPath(parsePagePath(value))
      setError(null)
    },
  }
}

function EditablePagePath({
  path,
  pending,
  onRename,
}: {
  path: string
  pending?: boolean
  onRename: (newPath: string) => void
}) {
  const { isEditing, draftPath, error, startEditing, cancel, commit, updateDraft } =
    useInlinePageRename(path, onRename)

  if (!isEditing) {
    return (
      <Button variant="ghost" size="link" disabled={pending} onClick={startEditing}>
        {path}
      </Button>
    )
  }

  return (
    <form
      className="space-y-1"
      onSubmit={(e) => {
        e.preventDefault()
        commit()
      }}
    >
      <Input
        aria-label={`Rename ${path}`}
        className="h-6 px-2 text-base"
        value={draftPath}
        autoFocus
        disabled={pending}
        onChange={(e) => updateDraft(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            cancel()
          }
        }}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}

function PageRow({
  path,
  actions,
}: {
  path: string
  actions?: {
    onCopy: () => void
    onRename: (newPath: string) => void
    onDelete: () => void
  }
}) {
  const pending = !actions
  return (
    <>
      <EditablePagePath
        path={path}
        pending={pending}
        onRename={(next) => actions?.onRename(next)}
      />
      {pending ? (
        <Button size="sm" disabled>
          Edit
        </Button>
      ) : (
        <Link
          className={buttonVariants({ size: "sm", className: "no-underline" })}
          href={`/cms/edit${path}`}
          prefetch={false}
        >
          Edit
        </Link>
      )}
      <Button aria-label={`Copy ${path}`} size="sm" onClick={actions?.onCopy} disabled={pending}>
        Copy
      </Button>

      <ConfirmDialog
        trigger={
          <Button
            aria-label={`Delete ${path}`}
            variant="destructive"
            size="sm"
            disabled={pending}
          />
        }
        triggerLabel="Delete"
        title="Delete Page?"
        description={`This permanently deletes ${path} and its Revision history.`}
        confirmLabel="Delete"
        disabled={pending}
        onConfirm={() => actions?.onDelete()}
      />
    </>
  )
}

export function Pages() {
  const { form, pages, list, addPage, retry, isPending, deletePage, copyPage, renamePage } =
    useOberonPages()

  return (
    <Grid className="grid-cols-[1fr_auto_auto_auto]">
      <GridHeading>Path</GridHeading>
      <GridHeading className="col-span-3" />
      <Form {...form}>
        <form className="contents" onSubmit={addPage}>
          <FormField
            control={form.control}
            name="path"
            render={({ field }) => (
              <FormItem className="row-span-2">
                <FormControl>
                  <Input
                    aria-label="Page path"
                    placeholder=""
                    disabled={isPending}
                    {...field}
                    onChange={(e) => {
                      field.onChange(parsePagePath(e.currentTarget.value))
                    }}
                  />
                </FormControl>
                <FormMessage role="alert">{form.formState.errors.path?.message}</FormMessage>
              </FormItem>
            )}
          />
          <Button type="submit" className="col-span-3 row-span-2" disabled={isPending}>
            Add Page
          </Button>
        </form>
      </Form>
      {list.isPending && (
        <p role="status" className="col-span-4">
          Loading Pages…
        </p>
      )}
      {list.isError && (
        <div className="col-span-4">
          <p role="alert" className="text-destructive">
            {form.formState.errors.root?.refresh?.message ?? "Could not load Pages."}
          </p>
          <Button disabled={list.isFetching} onClick={retry}>
            Retry loading Pages
          </Button>
        </div>
      )}
      {list.isSuccess &&
        pages.map((page) => (
          <PageRow
            key={page.componentKey ?? page.path}
            path={page.path}
            actions={
              "pending" in page
                ? undefined
                : {
                    onCopy: () => copyPage(page),
                    onRename: (newPath) => renamePage(page, newPath),
                    onDelete: () => deletePage(page),
                  }
            }
          />
        ))}
    </Grid>
  )
}
