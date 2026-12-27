"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { Spinner } from "@tohuhono/ui/spinner"
import { useState, useRef } from "react"
import { useForm } from "react-hook-form"
import type { z } from "zod"

import { useDeleteComponent } from "../hooks/use-components"
import { clearLocalData } from "../hooks/use-local-data"
import { useCan } from "../hooks/use-oberon"
import { useAddPage, useCopyPage, usePages, useRenamePage } from "../hooks/use-pages"
import { AddPageSchema, PagePathSchema, type OberonPageMapping } from "../lib/dtd"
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
  const { pages, isPending } = usePages()
  const form = useForm<z.infer<typeof AddPageSchema>>({
    resolver: zodResolver(AddPageSchema),
    defaultValues: { path: "" },
  })
  const add = useAddPage({
    onSuccess: () => form.reset(),
    onError: (error) => form.setError("path", { message: error.message }),
  })
  const copy = useCopyPage()
  const pendingPath = add.isPending
    ? add.variables.path
    : copy.isPending
      ? copy.variables.path
      : undefined
  return {
    form,
    isPending,
    pages,
    isAdding: add.isPending,
    pendingPath,
    addPage: form.handleSubmit((data) => add.mutate(data)),
    copyPage: (source: OberonPageMapping) =>
      copy.mutate({ componentKey: source.componentKey, path: copyPath(pages, source.path) }),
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
  componentKey,
  pending,
  canRename,
  onCopy,
}: {
  path: string
  componentKey?: string
  pending?: boolean
  canRename?: boolean
  onCopy?: () => void
}) {
  const rename = useRenamePage()
  const remove = useDeleteComponent({
    onSuccess: () => clearLocalData(path),
  })
  const rowPending = Boolean(pending || rename.isPending || remove.isPending)

  return (
    <>
      {canRename && componentKey ? (
        <EditablePagePath
          path={path}
          pending={rowPending}
          onRename={async (newPath) => {
            await rename.mutateAsync({ oldPath: path, newPath })
          }}
        />
      ) : (
        <Button variant="ghost" size="link" disabled>
          {path}
        </Button>
      )}
      {rowPending ? (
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
      <Button aria-label={`Copy ${path}`} size="sm" onClick={onCopy} disabled={rowPending}>
        Copy
      </Button>

      {componentKey ? (
        <ConfirmDialog
          trigger={
            <Button
              aria-label={`Delete ${path}`}
              variant="destructive"
              size="sm"
              disabled={rowPending}
            />
          }
          triggerLabel="Delete"
          title="Delete Page?"
          description={`This permanently deletes ${path} and its Revision history.`}
          confirmLabel="Delete"
          disabled={rowPending}
          onConfirm={() => remove.mutateAsync({ key: componentKey })}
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
  const { form, pages, pendingPath, isPending, addPage, isAdding, copyPage } = useOberonPages()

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
                      disabled={isAdding}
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
            <Button type="submit" className="col-span-3 row-span-2" disabled={isAdding}>
              Add Page
            </Button>
          </form>
        </Form>
      )}
      {isPending ? (
        <Spinner className="col-span-full" />
      ) : (
        <>
          {pages
            .filter((page) => page.path !== pendingPath)
            .map((page) =>
              canWrite ? (
                <PageRow
                  key={page.componentKey}
                  path={page.path}
                  componentKey={page.componentKey}
                  canRename={canRename}
                  onCopy={() => copyPage(page)}
                />
              ) : (
                <span className="col-span-4" key={page.componentKey}>
                  {page.path}
                </span>
              ),
            )}
          {pendingPath && <PageRow pending path={pendingPath} />}
        </>
      )}
    </Grid>
  )
}
