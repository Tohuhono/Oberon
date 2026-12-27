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

function useConfirmDialog(onConfirm: () => void | Promise<void>) {
  const [open, setOpen] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const confirm = async () => {
    if (isPending) return
    setIsPending(true)
    try {
      await Promise.resolve(onConfirm()).catch(() => undefined)
    } finally {
      setIsPending(false)
      setOpen(false)
    }
  }
  return { open, isPending, confirm, onOpenChange: setOpen }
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
  const { open, isPending, onOpenChange, confirm } = useConfirmDialog(onConfirm)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger}>{triggerLabel}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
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
