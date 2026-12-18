"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { useAsyncAction } from "../hooks/use-async-action"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import { CreateReleaseSchema, type ReleaseListContextData } from "../lib/dtd"
import {
  OpenReleaseRow,
  PublishedReleaseRow,
  type ReleaseComponentCatalog,
} from "./releases/release-row"

function useCreateRelease() {
  const { createRelease } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const { isPending, run } = useAsyncAction()

  const form = useForm<z.infer<typeof CreateReleaseSchema>>({
    resolver: zodResolver(CreateReleaseSchema),
    defaultValues: { title: "" },
  })

  const onSubmit = form.handleSubmit(({ title }) => {
    run(async () => {
      await createRelease({ title })
      form.reset()
      refresh()
    })
  })

  return { form, isPending, onSubmit }
}

export function Releases({ data }: { data: ReleaseListContextData }) {
  const { form, isPending, onSubmit } = useCreateRelease()

  const catalog: ReleaseComponentCatalog = {
    pathsByKey: new Map(data.pages.map((page) => [page.componentKey, page.path])),
    sharedByKey: new Map(data.sharedComponents.map((shared) => [shared.key, shared])),
  }

  const openReleases = data.releases.filter((release) => release.status === "open")
  const publishedReleases = data.releases.filter((release) => release.status === "published")

  return (
    <div className="space-y-8">
      <Grid className="grid-cols-[1fr_auto_auto_auto]">
        <GridHeading>Release</GridHeading>
        <GridHeading className="col-span-3" />
        <Form {...form}>
          <form className="contents" onSubmit={onSubmit}>
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem className="row-span-2">
                  <FormControl>
                    <Input
                      aria-label="Release title"
                      placeholder=""
                      disabled={isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.title?.message}</FormMessage>
                </FormItem>
              )}
            />
            <Button type="submit" className="col-span-3 row-span-2" disabled={isPending}>
              Create Release
            </Button>
          </form>
        </Form>
        {openReleases.length ? (
          openReleases.map((release) => (
            <OpenReleaseRow key={release.id} release={release} catalog={catalog} />
          ))
        ) : (
          <p className="col-span-4 text-sm text-muted-foreground">
            No open Releases. Create one to stage batched changes.
          </p>
        )}
      </Grid>

      {publishedReleases.length > 0 && (
        <section className="space-y-4 border-t pt-6 text-muted-foreground">
          <h2 className="m-0 text-sm font-medium text-muted-foreground">Published Releases</h2>
          <div className="space-y-4">
            {publishedReleases.map((release) => (
              <PublishedReleaseRow key={release.id} release={release} catalog={catalog} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
