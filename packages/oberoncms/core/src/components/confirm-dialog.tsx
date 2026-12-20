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
import { useRef, useState, type ComponentProps, type ReactElement } from "react"

import { reportError } from "../hooks/use-oberon"

function useConfirmDialog(onConfirm: () => void | Promise<void>) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string>()
  const visible = useRef(false)
  const onOpenChange = (next: boolean) => {
    visible.current = next
    setOpen(next)
    setError(undefined)
  }
  const confirm = async () => {
    setError(undefined)
    try {
      await onConfirm()
      setOpen(false)
    } catch (cause) {
      const failure = cause instanceof Error ? cause : new Error("Action failed.")
      if (visible.current) setError(failure.message)
      else reportError(failure)
    }
  }
  return { open, error, confirm, onOpenChange }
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
  const { open, error, onOpenChange, confirm } = useConfirmDialog(onConfirm)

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
          <Button variant={confirmVariant} disabled={disabled} onClick={confirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
