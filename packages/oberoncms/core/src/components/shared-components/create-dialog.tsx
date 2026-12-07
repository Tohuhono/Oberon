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
import { Input } from "@tohuhono/ui/input"
import { useState, useTransition } from "react"

import { useOberonActions, useOberonNavigation } from "../../hooks/use-oberon"
import { createSharedComponent, sharedComponentEditorUrl } from "../../lib/shared-components"

function useCreateSharedComponent() {
  const { addComponent } = useOberonActions()
  const { navigate } = useOberonNavigation()
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isCreating, startTransition] = useTransition()

  const clearError = () => setError(null)

  const handleCreate = () => {
    setError(null)
    startTransition(async () => {
      try {
        const component = createSharedComponent(name)
        await addComponent(component)
        navigate(sharedComponentEditorUrl(component.key))
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not create Shared component.")
      }
    })
  }

  return { name, setName, error, clearError, isCreating, handleCreate }
}

export function CreateSharedComponentDialog() {
  const { name, setName, error, clearError, isCreating, handleCreate } = useCreateSharedComponent()

  return (
    <Dialog onOpenChange={clearError}>
      <DialogTrigger render={<Button />}>+ New Shared component</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Shared component</DialogTitle>
          <DialogDescription>Choose a name for this source.</DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Shared component name"
          placeholder="For example, Site header"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={handleCreate} disabled={!name.trim() || isCreating}>
            Create Shared component
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
