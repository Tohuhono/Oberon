"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { useState, useRef } from "react"
import { useForm } from "react-hook-form"
import type { z } from "zod"

import { clearLocalData } from "../hooks/use-local-data"
import { reportError, useCan } from "../hooks/use-oberon"
import { AddPageSchema, PagePathSchema, type OberonPageMapping } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { parsePagePath } from "../lib/utils"
import { ConfirmDialog } from "./confirm-dialog"

function copyPath(pages: OberonPageMapping[], path: string) {
  let iterator = 0
  let newPath = `${path}_copy`

  while (pages.some((page) => page.path === newPath)) {
    newPath = `${path}_copy_${++iterator}`
  }

  return newPath
}

function useOberonPages() {
  const client = useQueryClient()
  const list = useQuery(rpc.pages.list.queryOptions())
  const pagesQuery = { queryKey: rpc.pages.key() }
  const form = useForm<z.infer<typeof AddPageSchema>>({
    resolver: zodResolver(AddPageSchema),
    defaultValues: { path: "" },
  })
  const refresh = async () => {
    try {
      await Promise.all(
        [pagesQuery, { queryKey: rpc.components.key() }, { queryKey: rpc.releases.key() }].map(
          (key) => client.invalidateQueries(key, { throwOnError: true }),
        ),
      )
    } catch {
      form.setError("root.refresh", { message: "Page saved. Could not refresh Pages." })
    }
  }
  const add = useMutation(
    rpc.pages.add.mutationOptions({
      onSuccess: () => {
        form.reset()
        return refresh()
      },
      onError: (error) => form.setError("path", { message: error.message }),
    }),
  )
  const copy = useMutation(
    rpc.pages.copy.mutationOptions({ onSuccess: refresh, onError: reportError }),
  )
  const rename = useMutation(rpc.pages.rename.mutationOptions({ onSuccess: refresh }))
  const remove = useMutation(
    rpc.components.delete.mutationOptions({
      onSuccess: async (_, target) => {
        clearLocalData(target.key)
        const path = list.data?.find((page) => page.componentKey === target.key)?.path
        if (path) clearLocalData(path)
        await refresh()
      },
    }),
  )
  const pendingPath = add.isPending
    ? add.variables.path
    : copy.isPending
      ? copy.variables.path
      : undefined
  const pages = list.data ?? []
  const isPending =
    add.isPending || copy.isPending || rename.isPending || remove.isPending || !list.isSuccess
  return {
    form,
    list,
    pages,
    isPending,
    pendingPath,
    addPage: form.handleSubmit((data) => add.mutate(data)),
    retry: async () => {
      if ((await list.refetch()).isSuccess) form.clearErrors("root.refresh")
    },
    copyPage: (source: OberonPageMapping) =>
      copy.mutate({ componentKey: source.componentKey, path: copyPath(pages, source.path) }),
    renamePage: async (target: OberonPageMapping, newPath: string) => {
      await rename.mutateAsync({ oldPath: target.path, newPath })
    },
    deletePage: (target: OberonPageMapping) => remove.mutateAsync({ key: target.componentKey }),
  }
}

function useInlinePageRename(path: string, onRename: (newPath: string) => Promise<void>) {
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

  const committing = useRef(false)
  const commit = async () => {
    if (!isEditing || committing.current) return
    if (draftPath === path) {
      cancel()
      return
    }
    const parsed = PagePathSchema.safeParse(draftPath)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid page path")
      return
    }
    try {
      committing.current = true
      await onRename(parsed.data)
      setIsEditing(false)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not rename Page")
    } finally {
      committing.current = false
    }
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
  onRename: (newPath: string) => Promise<void>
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
  pending,
  onCopy,
  onRename,
  onDelete,
}: {
  path: string
  pending?: boolean
  onCopy?: () => void
  onRename?: (newPath: string) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  return (
    <>
      {onRename ? (
        <EditablePagePath path={path} pending={pending} onRename={onRename} />
      ) : (
        <Button variant="ghost" size="link" disabled>
          {path}
        </Button>
      )}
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
      <Button aria-label={`Copy ${path}`} size="sm" onClick={onCopy} disabled={pending}>
        Copy
      </Button>

      {onDelete ? (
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
          onConfirm={onDelete}
        />
      ) : (
        <Button size="sm" disabled aria-label={"Delete " + path}>
          Delete
        </Button>
      )}
    </>
  )
}

export function Pages() {
  const canWrite = useCan({ action: "components", permission: "write" })
  const canRename = useCan({ action: "pages", permission: "write" })
  const {
    form,
    pages,
    pendingPath,
    list,
    addPage,
    retry,
    isPending,
    deletePage,
    copyPage,
    renamePage,
  } = useOberonPages()

  return (
    <Grid className="grid-cols-[1fr_auto_auto_auto]">
      <GridHeading>Path</GridHeading>
      <GridHeading className="col-span-3" />
      {canWrite && (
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
      )}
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
      {(list.isSuccess ||
        (list.isRefetchError && !("status" in list.error && list.error.status === 403))) &&
        pages
          .filter((page) => page.path !== pendingPath)
          .map((page) =>
            canWrite ? (
              <PageRow
                key={page.componentKey}
                path={page.path}
                pending={isPending}
                onCopy={() => copyPage(page)}
                onRename={canRename ? (newPath) => renamePage(page, newPath) : undefined}
                onDelete={() => deletePage(page)}
              />
            ) : (
              <span className="col-span-4" key={page.componentKey}>
                {page.path}
              </span>
            ),
          )}
      {pendingPath && <PageRow pending path={pendingPath} />}
    </Grid>
  )
}
