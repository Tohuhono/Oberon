"use client"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { Spinner } from "@tohuhono/ui/spinner"
import { Fragment } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import {
  useCreateSharedComponent,
  useDeleteComponent,
  useSharedComponentLibrary,
} from "../hooks/use-components"
import { useCan } from "../hooks/use-oberon"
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

function useCreateCustomComponent() {
  const form = useForm<z.infer<typeof AddCustomComponentSchema>>({
    resolver: zodResolver(AddCustomComponentSchema),
    defaultValues: { name: "" },
  })

  const create = useCreateSharedComponent({
    onError: (error) => form.setError("name", { message: error.message }),
    onSuccess: () => form.reset(),
  })
  return {
    form,
    isCreating: create.isPending,
    onSubmit: form.handleSubmit(({ name }) => create.mutate(createSharedComponent(name))),
  }
}

function CustomComponentRow({
  component,
  canWrite,
}: {
  component: OberonSharedComponentRecord
  canWrite: boolean
}) {
  const remove = useDeleteComponent()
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
                disabled={remove.isPending}
              />
            }
            triggerLabel="Delete"
            title="Delete Custom component?"
            description="Published Pages and other Custom components will omit this content. Deleting a Custom component does not check browser drafts."
            confirmLabel="Delete"
            disabled={remove.isPending}
            onConfirm={() => remove.mutateAsync({ key })}
          />
        </>
      )}
    </Fragment>
  )
}

export function CustomComponents() {
  const canWrite = useCan({ action: "components", permission: "write" })
  const list = useSharedComponentLibrary()
  const { form, isCreating, onSubmit } = useCreateCustomComponent()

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
                      disabled={isCreating}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage role="alert">{form.formState.errors.name?.message}</FormMessage>
                </FormItem>
              )}
            />
            <Button type="submit" className="col-span-2 row-span-2" disabled={isCreating}>
              Create component
            </Button>
          </form>
        </Form>
      )}
      {list.isPending ? (
        <Spinner className="col-span-full" />
      ) : list.data?.length ? (
        list.data.map((component) => (
          <CustomComponentRow key={component.key} component={component} canWrite={canWrite} />
        ))
      ) : (
        list.data && (
          <p className="col-span-full text-sm text-muted-foreground">
            No Custom components yet. Enter a name above to create one.
          </p>
        )
      )}
    </Grid>
  )
}
