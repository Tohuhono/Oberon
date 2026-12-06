"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tohuhono/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { Fragment, useOptimistic, useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import { PagePathSchema, type OberonPageMeta } from "../lib/dtd"
import { getPublicationStatusLabel, parsePagePath } from "../lib/utils"

const AddPagePathSchema = z.object({ path: PagePathSchema })

function copyPath(optimisticPages: OberonPageMeta[], path: string) {
  let iterator = 0
  let newPath = `${path}_copy`

  while (optimisticPages.some((page) => page.path === newPath)) {
    newPath = `${path}_copy_${++iterator}`
  }

  return newPath
}

const useOberonPages = (pages: OberonPageMeta[]) => {
  const { deleteComponent, addComponent, getRevision, unpublishComponent, renamePage } =
    useOberonActions()
  const { refresh } = useOberonNavigation()
  const [optimisticPages, optimisticPageUpdate] = useOptimistic<OberonPageMeta[]>(pages)
  const [isPending, startTransition] = useTransition()

  return {
    pages: optimisticPages,
    isPending,
    addPage: ({ path }: z.infer<typeof AddPagePathSchema>) => {
      startTransition(async () => {
        optimisticPageUpdate([
          ...optimisticPages,
          {
            key: `pending:${path}`,
            path,
            type: "page",
            latestRevisionId: "pending",
            publishedRevisionId: null,
            updatedAt: new Date(),
            updatedBy: "",
            publishedAt: null,
            publishedBy: null,
            pending: true,
          },
        ])
        await addComponent({ path, type: "page" })
      })
    },
    copyPage: (source: OberonPageMeta) => {
      startTransition(async () => {
        const newPath = copyPath(optimisticPages, source.path)
        optimisticPageUpdate([
          ...optimisticPages,
          {
            key: `pending:${newPath}`,
            path: newPath,
            type: "page",
            latestRevisionId: "pending",
            publishedRevisionId: null,
            updatedAt: new Date(),
            updatedBy: "",
            publishedAt: null,
            publishedBy: null,
            pending: true,
          },
        ])
        const revision = await getRevision({
          componentKey: source.key,
          revisionId: source.latestRevisionId,
        })
        await addComponent({ path: newPath, type: "page", data: revision?.data })
      })
    },
    unpublishPage: (target: OberonPageMeta) => {
      startTransition(async () => {
        optimisticPageUpdate(
          optimisticPages.map((page) =>
            page.key === target.key ? { ...page, pending: true } : page,
          ),
        )
        await unpublishComponent({ key: target.key })
      })
    },
    renamePagePath: async (oldPath: string, newPath: string) => {
      await renamePage({ oldPath, newPath })
      refresh()
    },
    deletePage: (target: OberonPageMeta) => {
      startTransition(async () => {
        optimisticPageUpdate(
          optimisticPages.map((page) =>
            page.key === target.key ? { ...page, pending: true } : page,
          ),
        )
        await deleteComponent({ key: target.key })
        clearLocalData(target.key)
        clearLocalData(target.path)
      })
    },
  }
}

function DeletePageDialog({
  route,
  disabled,
  onDelete,
}: {
  route: string
  disabled?: boolean
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            aria-label={`Delete ${route}`}
            variant="destructive"
            size="sm"
            disabled={disabled}
          />
        }
      >
        Delete
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Page?</DialogTitle>
          <DialogDescription>
            This permanently deletes {route} and its Revision history.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button
            variant="destructive"
            disabled={disabled}
            onClick={() => {
              setOpen(false)
              onDelete()
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RenamePageDialog({
  currentPath,
  disabled,
  onRename,
}: {
  currentPath: string
  disabled?: boolean
  onRename: (oldPath: string, newPath: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [nextPath, setNextPath] = useState(currentPath)
  const [error, setError] = useState<string | null>(null)
  const [isRenaming, startTransition] = useTransition()

  const handleRename = () => {
    const parsed = PagePathSchema.safeParse(nextPath)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid page path")
      return
    }
    setError(null)
    startTransition(async () => {
      try {
        await onRename(currentPath, parsed.data)
        setOpen(false)
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not rename page")
      }
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        setNextPath(currentPath)
        setError(null)
      }}
    >
      <DialogTrigger
        render={
          <Button
            aria-label={`Rename ${currentPath}`}
            variant="outline"
            size="sm"
            disabled={disabled}
          />
        }
      >
        Rename
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename Page</DialogTitle>
          <DialogDescription>
            Change the public URL path for {currentPath}. Revision history is preserved.
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="New page path"
          value={nextPath}
          onChange={(e) => setNextPath(parsePagePath(e.currentTarget.value))}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={handleRename} disabled={isRenaming || !nextPath}>
            Save Path
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function Pages({ pages: serverPages }: { pages: OberonPageMeta[] }) {
  const { pages, isPending, deletePage, addPage, copyPage, unpublishPage, renamePagePath } =
    useOberonPages(serverPages)

  const form = useForm<z.infer<typeof AddPagePathSchema>>({
    resolver: zodResolver(AddPagePathSchema),
    defaultValues: {
      path: "",
    },
  })

  return (
    <Grid className="grid-cols-[1fr_auto_auto_auto_auto_auto_auto_auto]">
      <GridHeading>Path</GridHeading>
      <GridHeading>Status</GridHeading>
      <GridHeading>Updated</GridHeading>
      <GridHeading>By</GridHeading>
      <GridHeading className="col-span-4" />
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
          <div className="col-span-3 row-span-2" />
          <Button type="submit" className="col-span-4 row-span-2" disabled={isPending}>
            Add Page
          </Button>
        </form>
      </Form>
      {pages.map((page) => {
        const {
          key,
          path: route,
          updatedBy,
          updatedAt,
          publishedRevisionId,
          latestRevisionId,
          pending,
        } = page
        const isPublished = publishedRevisionId !== null

        return (
          <Fragment key={key}>
            <Link
              className={buttonVariants({
                variant: "ghost",
                size: "link",
                className: "no-underline",
              })}
              href={route}
              prefetch={false}
            >
              {route}
            </Link>
            <div className="flex items-center gap-1 text-xs">
              <span className="rounded-full border px-2 py-0.5">
                {getPublicationStatusLabel({ publishedRevisionId, latestRevisionId })}
              </span>
              {isPublished && (
                <Button
                  aria-label={`Unpublish ${route}`}
                  variant="ghost"
                  size="sm"
                  onClick={() => unpublishPage(page)}
                  disabled={pending}
                >
                  Unpublish
                </Button>
              )}
            </div>
            <div className="text-sm">
              <LocalDate date={updatedAt} />
            </div>
            <div aria-label={`${route} updated by`} className="text-sm">
              {updatedBy}
            </div>
            {pending ? (
              <Button size="sm" disabled>
                Edit
              </Button>
            ) : (
              <Link
                className={buttonVariants({
                  size: "sm",
                  className: "no-underline",
                })}
                href={`/cms/edit${route}`}
                prefetch={false}
              >
                Edit
              </Link>
            )}

            <RenamePageDialog currentPath={route} disabled={pending} onRename={renamePagePath} />

            <Button
              aria-label={`Copy ${route}`}
              size="sm"
              onClick={() => copyPage(page)}
              disabled={pending}
            >
              Copy
            </Button>

            <DeletePageDialog route={route} disabled={pending} onDelete={() => deletePage(page)} />
          </Fragment>
        )
      })}
    </Grid>
  )
}
