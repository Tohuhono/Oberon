"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@tohuhono/ui/button"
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
import { Input } from "@tohuhono/ui/input"
import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"

import { useAsyncAction } from "../../hooks/use-async-action"
import { PagePathSchema } from "../../lib/dtd"
import { parsePagePath } from "../../lib/utils"

const RenamePageFormSchema = z.object({ path: PagePathSchema })

function useRenamePageDialog({
  currentPath,
  onRename,
}: {
  currentPath: string
  onRename: (newPath: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const { isPending, run } = useAsyncAction()

  const form = useForm<z.infer<typeof RenamePageFormSchema>>({
    resolver: zodResolver(RenamePageFormSchema),
    defaultValues: { path: currentPath },
  })

  const onOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    form.reset({ path: currentPath })
  }

  const onSubmit = form.handleSubmit(({ path }) => {
    run(
      async () => {
        await onRename(path)
        setOpen(false)
      },
      (cause) => {
        form.setError("path", {
          message: cause instanceof Error ? cause.message : "Could not rename page",
        })
      },
    )
  })

  const pathValue = useWatch({ control: form.control, name: "path" })

  return { open, isPending, form, pathValue, onOpenChange, onSubmit }
}

export function RenamePageDialog({
  currentPath,
  disabled,
  onRename,
}: {
  currentPath: string
  disabled?: boolean
  onRename: (newPath: string) => Promise<void>
}) {
  const { open, isPending, form, pathValue, onOpenChange, onSubmit } = useRenamePageDialog({
    currentPath,
    onRename,
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4">
            <FormField
              control={form.control}
              name="path"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      aria-label="New page path"
                      disabled={isPending}
                      {...field}
                      onChange={(e) => {
                        form.setValue("path", parsePagePath(e.currentTarget.value))
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={isPending || !pathValue}>
                Save Path
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
