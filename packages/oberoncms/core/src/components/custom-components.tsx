"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { Fragment } from "react"
import { useForm } from "react-hook-form"
import useSWR from "swr"
import { z } from "zod"

import { useAsyncAction } from "../hooks/use-async-action"
import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { OberonSharedComponentRecord } from "../lib/dtd"
import {
  createSharedComponent,
  getSharedComponentTitle,
  sharedComponentEditorUrl,
} from "../lib/shared-components"
import { ConfirmDialog } from "./confirm-dialog"

const AddCustomComponentSchema = z.object({
  name: z.string().trim().min(1, "Name cannot be empty"),
})

function useCustomComponents() {
  const { addComponent, deleteComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const { isPending, run } = useAsyncAction()

  const form = useForm<z.infer<typeof AddCustomComponentSchema>>({
    resolver: zodResolver(AddCustomComponentSchema),
    defaultValues: { name: "" },
  })

  const onSubmit = form.handleSubmit(({ name }) => {
    run(async () => {
      await addComponent(createSharedComponent(name))
      form.reset()
      refresh()
    })
  })

  const deleteCustomComponent = (key: string) => {
    run(async () => {
      await deleteComponent({ key })
      clearLocalData(key)
      refresh()
    })
  }

  return { form, isPending, onSubmit, deleteCustomComponent }
}

function CustomComponentRow({
  component,
  canWrite,
  isPending,
  onDelete,
}: {
  component: OberonSharedComponentRecord
  canWrite: boolean
  isPending: boolean
  onDelete: () => void
}) {
  const { key, data } = component
  const title = getSharedComponentTitle(data, key)
  const componentUrl = sharedComponentEditorUrl(key)

  return (
    <Fragment>
      {canWrite ? (
        <Link
          className={buttonVariants({
            variant: "ghost",
            size: "link",
            className: "no-underline",
          })}
          href={componentUrl}
          prefetch={false}
        >
          {title}
        </Link>
      ) : (
        <span className="truncate">{title}</span>
      )}
      {canWrite && (
        <>
          <Link
            className={buttonVariants({
              size: "sm",
              className: "no-underline",
            })}
            href={componentUrl}
            prefetch={false}
          >
            Edit
          </Link>
          <ConfirmDialog
            trigger={
              <Button
                aria-label={`Delete ${title}`}
                variant="destructive"
                size="sm"
                disabled={isPending}
              />
            }
            triggerLabel="Delete"
            title="Delete Custom component?"
            description="Published Pages and other Custom components will omit this content. Deleting a Custom component does not check browser drafts."
            confirmLabel="Delete"
            disabled={isPending}
            onConfirm={onDelete}
          />
        </>
      )}
    </Fragment>
  )
}

export function CustomComponents({ components }: { components: OberonSharedComponentRecord[] }) {
  const { can } = useOberonActions()
  const { data: canWrite = false } = useSWR("/can/components/write", () =>
    can({ action: "components", permission: "write" }),
  )
  const { form, isPending, onSubmit, deleteCustomComponent } = useCustomComponents()

  return (
    <Grid className={canWrite ? "grid-cols-[1fr_auto_auto]" : "grid-cols-[1fr]"}>
      <GridHeading>Name</GridHeading>
      {canWrite && <GridHeading className="col-span-2" />}
      {canWrite && (
        <Form {...form}>
          <form className="contents" onSubmit={onSubmit}>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="row-span-2">
                  <FormControl>
                    <Input
                      aria-label="Custom component name"
                      placeholder=""
                      disabled={isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.name?.message}</FormMessage>
                </FormItem>
              )}
            />
            <Button type="submit" className="col-span-2 row-span-2" disabled={isPending}>
              Create component
            </Button>
          </form>
        </Form>
      )}
      {components.length ? (
        components.map((component) => (
          <CustomComponentRow
            key={component.key}
            component={component}
            canWrite={canWrite}
            isPending={isPending}
            onDelete={() => deleteCustomComponent(component.key)}
          />
        ))
      ) : (
        <p className="col-span-full text-sm text-muted-foreground">
          No Custom components yet. Enter a name above to create one.
        </p>
      )}
    </Grid>
  )
}
