"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { toast } from "@tohuhono/ui/toast"
import { useOptimistic, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import { PagePathSchema, type OberonPageMapping } from "../lib/dtd"
import { parsePagePath } from "../lib/utils"
import { ConfirmDialog } from "./confirm-dialog"

const AddPagePathSchema = z.object({ path: PagePathSchema })

function copyPath(optimisticPages: OberonPageMapping[], path: string) {
  let iterator = 0
  let newPath = `${path}_copy`

  while (optimisticPages.some((page) => page.path === newPath)) {
    newPath = `${path}_copy_${++iterator}`
  }

  return newPath
}

const useOberonPages = (pages: OberonPageMapping[]) => {
  const { deleteComponent, addComponent, getComponent, getRevision, renamePage } =
    useOberonActions()
  const [optimisticPages, optimisticPageUpdate] =
    useOptimistic<Array<OberonPageMapping & { pending?: boolean }>>(pages)
  const [isPending, startTransition] = useTransition()

  return {
    pages: optimisticPages,
    isPending,
    addPage: ({ path }: z.infer<typeof AddPagePathSchema>) => {
      startTransition(async () => {
        optimisticPageUpdate([
          ...optimisticPages,
          { componentKey: `pending:${path}`, path, pending: true },
        ])
        await addComponent({ path, type: "page" })
      })
    },
    copyPage: (source: OberonPageMapping) => {
      startTransition(async () => {
        const newPath = copyPath(optimisticPages, source.path)
        optimisticPageUpdate([
          ...optimisticPages,
          { componentKey: `pending:${newPath}`, path: newPath, pending: true },
        ])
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
  pending,
  onCopy,
  onRename,
  onDelete,
}: {
  path: string
  pending?: boolean
  onCopy: () => void
  onRename: (newPath: string) => void
  onDelete: () => void
}) {
  return (
    <>
      <EditablePagePath path={path} pending={pending} onRename={onRename} />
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
    </>
  )
}

export function Pages({ pages: serverPages }: { pages: OberonPageMapping[] }) {
  const { pages, isPending, deletePage, addPage, copyPage, renamePage } =
    useOberonPages(serverPages)

  const form = useForm<z.infer<typeof AddPagePathSchema>>({
    resolver: zodResolver(AddPagePathSchema),
    defaultValues: {
      path: "",
    },
  })

  return (
    <Grid className="grid-cols-[1fr_auto_auto_auto]">
      <GridHeading>Path</GridHeading>
      <GridHeading className="col-span-3" />
      <Form {...form}>
        <form
          className="contents"
          onSubmit={form.handleSubmit((data) => {
            addPage(data)
            form.reset()
          })}
        >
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
                      form.setValue("path", parsePagePath(e.currentTarget.value))
                    }}
                  />
                </FormControl>
                <FormMessage>{form.formState.errors.path?.message}</FormMessage>
              </FormItem>
            )}
          />
          <Button type="submit" className="col-span-3 row-span-2" disabled={isPending}>
            Add Page
          </Button>
        </form>
      </Form>
      {pages.map((page) => (
        <PageRow
          key={page.componentKey}
          path={page.path}
          pending={page.pending}
          onCopy={() => copyPage(page)}
          onRename={(newPath) => renamePage(page, newPath)}
          onDelete={() => deletePage(page)}
        />
      ))}
    </Grid>
  )
}
