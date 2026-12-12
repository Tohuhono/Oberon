"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { Fragment, useOptimistic, useTransition } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import { PagePathSchema, type OberonPageMeta } from "../lib/dtd"
import { parsePagePath } from "../lib/utils"
import { ConfirmDialog } from "./confirm-dialog"

const AddPagePathSchema = z.object({ path: PagePathSchema })

function copyPath(optimisticPages: OberonPageMeta[], path: string) {
  let iterator = 0
  let newPath = `${path}_copy`

  while (optimisticPages.some((page) => page.path === newPath)) {
    newPath = `${path}_copy_${++iterator}`
  }

  return newPath
}

function createPendingPage(path: string): OberonPageMeta {
  return {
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
  }
}

const useOberonPages = (pages: OberonPageMeta[]) => {
  const { deleteComponent, addComponent, getRevision } = useOberonActions()
  const [optimisticPages, optimisticPageUpdate] = useOptimistic<OberonPageMeta[]>(pages)
  const [isPending, startTransition] = useTransition()

  return {
    pages: optimisticPages,
    isPending,
    addPage: ({ path }: z.infer<typeof AddPagePathSchema>) => {
      startTransition(async () => {
        optimisticPageUpdate([...optimisticPages, createPendingPage(path)])
        await addComponent({ path, type: "page" })
      })
    },
    copyPage: (source: OberonPageMeta) => {
      startTransition(async () => {
        const newPath = copyPath(optimisticPages, source.path)
        optimisticPageUpdate([...optimisticPages, createPendingPage(newPath)])
        const revision = await getRevision({
          componentKey: source.key,
          revisionId: source.latestRevisionId,
        })
        await addComponent({ path: newPath, type: "page", data: revision?.data })
      })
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

function PageRow({
  page,
  onCopy,
  onDelete,
}: {
  page: OberonPageMeta
  onCopy: () => void
  onDelete: () => void
}) {
  const { path, pending } = page

  return (
    <Fragment>
      <Link
        className={buttonVariants({
          variant: "ghost",
          size: "link",
          className: "no-underline",
        })}
        href={path}
        prefetch={false}
      >
        {path}
      </Link>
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
    </Fragment>
  )
}

export function Pages({ pages: serverPages }: { pages: OberonPageMeta[] }) {
  const { pages, isPending, deletePage, addPage, copyPage } = useOberonPages(serverPages)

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
          key={page.key}
          page={page}
          onCopy={() => copyPage(page)}
          onDelete={() => deletePage(page)}
        />
      ))}
    </Grid>
  )
}
