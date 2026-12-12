"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { Fragment, useOptimistic, useTransition } from "react"
import { useForm } from "react-hook-form"
import useSWR from "swr"
import { z } from "zod"

import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import type { MaybeOptimistic, OberonSharedComponentRecord } from "../lib/dtd"
import {
  createSharedComponent,
  getSharedComponentTitle,
  sharedComponentEditorUrl,
} from "../lib/shared-components"
import { ConfirmDialog } from "./confirm-dialog"

const AddCustomComponentSchema = z.object({
  name: z.string().trim().min(1, "Name cannot be empty"),
})

type OptimisticSharedComponent = MaybeOptimistic<OberonSharedComponentRecord>

function createPendingSharedComponent({
  key,
  data,
}: ReturnType<typeof createSharedComponent>): OptimisticSharedComponent {
  return {
    key,
    type: "shared",
    latestRevisionId: "pending",
    publishedRevisionId: null,
    publishedData: null,
    data,
    updatedAt: new Date(),
    updatedBy: "",
    publishedAt: null,
    publishedBy: null,
    pending: true,
  }
}

function useCustomComponents(sharedComponents: OberonSharedComponentRecord[]) {
  const { addComponent, deleteComponent } = useOberonActions()
  const [optimisticComponents, setOptimisticComponents] =
    useOptimistic<OptimisticSharedComponent[]>(sharedComponents)
  const [isPending, startTransition] = useTransition()
  const form = useForm<z.infer<typeof AddCustomComponentSchema>>({
    resolver: zodResolver(AddCustomComponentSchema),
    defaultValues: {
      name: "",
    },
  })

  const onSubmit = form.handleSubmit(({ name }) => {
    startTransition(async () => {
      const component = createSharedComponent(name)
      setOptimisticComponents([...optimisticComponents, createPendingSharedComponent(component)])
      await addComponent(component)
    })
    form.reset()
  })

  const deleteCustomComponent = (target: OberonSharedComponentRecord) => {
    startTransition(async () => {
      setOptimisticComponents(
        optimisticComponents.map((item) =>
          item.key === target.key ? { ...item, pending: true } : item,
        ),
      )
      await deleteComponent({ key: target.key })
      clearLocalData(target.key)
    })
  }

  return {
    components: optimisticComponents,
    form,
    isPending,
    onSubmit,
    deleteCustomComponent,
  }
}

function CustomComponentRow({
  component,
  canWrite,
  onDelete,
}: {
  component: OptimisticSharedComponent
  canWrite: boolean
  onDelete: () => void
}) {
  const { key, data, pending } = component
  const title = getSharedComponentTitle(data, key)
  const componentUrl = sharedComponentEditorUrl(key)

  return (
    <Fragment>
      {canWrite && !pending ? (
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
              href={componentUrl}
              prefetch={false}
            >
              Edit
            </Link>
          )}
          <ConfirmDialog
            trigger={
              <Button
                aria-label={`Delete ${title}`}
                variant="destructive"
                size="sm"
                disabled={pending}
              />
            }
            triggerLabel="Delete"
            title="Delete Custom component?"
            description="Published Pages and other Custom components will omit this content. Deleting a Custom component does not check browser drafts."
            confirmLabel="Delete"
            disabled={pending}
            onConfirm={onDelete}
          />
        </>
      )}
    </Fragment>
  )
}

export function SharedComponents({
  sharedComponents: serverComponents,
}: {
  sharedComponents: OberonSharedComponentRecord[]
}) {
  const { can } = useOberonActions()
  const { data: canWrite = false } = useSWR("/can/pages/write", () =>
    can({ action: "pages", permission: "write" }),
  )
  const { components, form, isPending, onSubmit, deleteCustomComponent } =
    useCustomComponents(serverComponents)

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
            onDelete={() => deleteCustomComponent(component)}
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
