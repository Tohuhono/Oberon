"use client"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Input } from "@tohuhono/ui/input"
import { Spinner } from "@tohuhono/ui/spinner"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { useRefresh, useCan } from "../hooks/use-oberon"
import { CreateReleaseSchema } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { OpenReleaseRow, PublishedReleaseRow } from "./releases/release-row"

function useCreateRelease() {
  const refresh = useRefresh(rpc.releases.key())
  const form = useForm<z.infer<typeof CreateReleaseSchema>>({
    resolver: zodResolver(CreateReleaseSchema),
    defaultValues: { title: "" },
  })

  const { mutate, isPending } = useMutation(
    rpc.releases.create.mutationOptions({
      onError: (error) => form.setError("title", { message: error.message }),
      onSuccess: () => {
        form.reset()
        return refresh()
      },
    }),
  )
  const onSubmit = form.handleSubmit((data) => mutate(data))

  return { form, isPending, onSubmit }
}

function OpenReleaseRows({ canWrite }: { canWrite: boolean }) {
  const releases = useQuery(rpc.releases.list.queryOptions())
  if (releases.isPending) return <Spinner className="col-span-full" />
  if (!releases.data) return null

  const openReleases = releases.data.filter((release) => release.status === "open")
  if (!openReleases.length) {
    return (
      <p className="col-span-4 text-sm text-muted-foreground">
        No open Releases. Create one to stage batched changes.
      </p>
    )
  }

  return openReleases.map((release) => (
    <OpenReleaseRow canWrite={canWrite} key={release.id} release={release} />
  ))
}

function PublishedReleasesSection() {
  const releases = useQuery(rpc.releases.list.queryOptions())
  const publishedReleases = releases.data?.filter((release) => release.status === "published") ?? []
  if (!publishedReleases.length) return null

  return (
    <section className="space-y-4 border-t pt-6 text-muted-foreground">
      <h2 className="m-0 text-sm font-medium text-muted-foreground">Published Releases</h2>
      <div className="space-y-4">
        {publishedReleases.map((release) => (
          <PublishedReleaseRow key={release.id} release={release} />
        ))}
      </div>
    </section>
  )
}

export function Releases() {
  const { form, isPending, onSubmit } = useCreateRelease()
  const canWrite = useCan({ action: "releases", permission: "write" })

  return (
    <div className="space-y-8">
      <Grid className="grid-cols-[1fr_auto_auto_auto]">
        <GridHeading>Release</GridHeading>
        <GridHeading className="col-span-3" />
        {canWrite && (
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
                    <FormMessage role="alert">{form.formState.errors.title?.message}</FormMessage>
                  </FormItem>
                )}
              />
              <Button type="submit" className="col-span-3 row-span-2" disabled={isPending}>
                Create Release
              </Button>
            </form>
          </Form>
        )}
        <OpenReleaseRows canWrite={canWrite} />
      </Grid>

      <PublishedReleasesSection />
    </div>
  )
}
