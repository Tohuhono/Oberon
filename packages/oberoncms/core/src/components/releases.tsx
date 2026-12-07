"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@tohuhono/ui/form"
import { Input } from "@tohuhono/ui/input"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { useAsyncAction } from "../hooks/use-async-action"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { ReleaseListContextData } from "../lib/dtd"
import { Menu } from "./menu"
import { ReleaseCard } from "./releases/release-card"

const CreateReleaseSchema = z.object({
  title: z.string().trim().min(1, "Release title is required"),
})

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

  const title = useWatch({ control: form.control, name: "title" })

  return { form, title, isPending, onSubmit }
}

export function Releases({ data }: { data: ReleaseListContextData }) {
  const { form, title, isPending, onSubmit } = useCreateRelease()

  const pagesByKey = new Map(data.pages.map((page) => [page.key, page]))
  const sharedByKey = new Map(data.sharedComponents.map((shared) => [shared.key, shared]))

  return (
    <div className="min-h-dvh bg-background">
      <Menu title="Releases" path="/cms/releases" />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-semibold">Releases</h1>
          <p className="text-sm text-muted-foreground">
            Batch publishes, unpublishes, and Page path renames across Components, preview them
            together, and publish atomically.
          </p>
        </header>

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex flex-wrap items-start gap-2">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem className="max-w-sm flex-1">
                  <FormControl>
                    <Input
                      aria-label="Release title"
                      placeholder="Release title (e.g. Autumn launch)"
                      disabled={isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={isPending || !title.trim()}>
              Create Release
            </Button>
          </form>
        </Form>

        <div className="space-y-4">
          {data.releases.length ? (
            data.releases.map((release) => (
              <ReleaseCard
                key={release.id}
                release={release}
                pages={data.pages}
                sharedComponents={data.sharedComponents}
                pagesByKey={pagesByKey}
                sharedByKey={sharedByKey}
              />
            ))
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No Releases yet. Create one to stage batched changes.
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
