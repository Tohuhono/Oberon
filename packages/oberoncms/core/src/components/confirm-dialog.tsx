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
import { useState, type ComponentProps, type ReactElement } from "react"

import { useAsyncAction } from "../hooks/use-async-action"

function useConfirmDialog(onConfirm: () => void | Promise<void>) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { isPending, run } = useAsyncAction()

  const onOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    setError(null)
  }

  const confirm = () => {
    setError(null)
    run(
      async () => {
        await onConfirm()
        setOpen(false)
      },
      (cause) => {
        setError(cause instanceof Error ? cause.message : "Action failed.")
      },
    )
  }

  return { open, error, isPending, onOpenChange, confirm }
}

export function ConfirmDialog({
  trigger,
  triggerLabel,
  title,
  description,
  confirmLabel,
  confirmVariant = "destructive",
  disabled,
  onConfirm,
}: {
  trigger: ReactElement
  triggerLabel: string
  title: string
  description: string
  confirmLabel: string
  confirmVariant?: ComponentProps<typeof Button>["variant"]
  disabled?: boolean
  onConfirm: () => void | Promise<void>
}) {
  const { open, error, isPending, onOpenChange, confirm } = useConfirmDialog(onConfirm)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger}>{triggerLabel}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant={confirmVariant} disabled={disabled || isPending} onClick={confirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
