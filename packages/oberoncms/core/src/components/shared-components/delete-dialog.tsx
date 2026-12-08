"use client"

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
import { useState, useTransition } from "react"

import { clearLocalData } from "../../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../../hooks/use-oberon"

function useDeleteSharedComponent(componentKey: string) {
  const { deleteComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isDeleting, startTransition] = useTransition()

  const onOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    setError(null)
  }

  const deleteSharedComponent = () => {
    setError(null)
    startTransition(async () => {
      try {
        await deleteComponent({ key: componentKey })
        clearLocalData(componentKey)
        setOpen(false)
        refresh()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not delete Shared component.")
      }
    })
  }

  return { open, error, isDeleting, onOpenChange, deleteSharedComponent }
}

export function DeleteSharedComponentDialog({ componentKey }: { componentKey: string }) {
  const { open, error, isDeleting, onOpenChange, deleteSharedComponent } =
    useDeleteSharedComponent(componentKey)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>Delete</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Shared component?</DialogTitle>
          <DialogDescription>
            Published Pages and other Shared components will omit this content. Deleting a Shared
            component does not check browser drafts.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" disabled={isDeleting} onClick={deleteSharedComponent}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
