"use client"

import { useGetPuck, createUsePuck, type Data } from "@puckeditor/core"
import { Button } from "@tohuhono/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tohuhono/ui/dialog"
import { useState } from "react"

import { useOberonNavigation, useCan } from "../../hooks/use-oberon"
import { useOpenReleases } from "../../hooks/use-releases"
import type { ComponentType, OberonRelease } from "../../lib/dtd"
import { previewUrl } from "../../lib/utils"
import { Menu } from "../menu"

const usePuck = createUsePuck()

function StagePickerDialog({
  open,
  onOpenChange,
  componentKey,
  releases,
  isPending,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  componentKey: string
  releases: OberonRelease[]
  isPending: boolean
  onSelect: (release: OberonRelease) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stage in Release</DialogTitle>
          <DialogDescription>Choose an open Release to stage this revision.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {releases.map((release) => {
            const isStaged = Object.hasOwn(release.entries, componentKey)
            return (
              <Button
                key={release.id}
                variant="outline"
                className="w-full justify-between"
                disabled={isPending}
                onClick={() => onSelect(release)}
              >
                <span className="truncate">{release.title}</span>
                {isStaged && <span className="text-xs text-muted-foreground">Staged</span>}
              </Button>
            )
          })}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function useStageAction({
  componentKey,
  onStage,
}: {
  componentKey: string
  onStage: (data: Data, release: OberonRelease, options?: { onSuccess?: () => void }) => void
}) {
  const canStage = useCan({ action: "releases", permission: "write" })
  const { releases } = useOpenReleases({ enabled: canStage })
  const getPuck = useGetPuck()
  const [open, setOpen] = useState(false)

  const stagedReleases = releases.filter((release) => Object.hasOwn(release.entries, componentKey))
  const directStageTarget =
    stagedReleases.length === 1
      ? stagedReleases[0]
      : stagedReleases.length === 0 && releases.length === 1
        ? releases[0]
        : null

  const handleClick = () => {
    if (directStageTarget) {
      onStage(getPuck().appState.data, directStageTarget)
      return
    }
    setOpen(true)
  }

  return {
    canStage,
    releases,
    open,
    setOpen,
    handleClick,
    handleSelect: (release: OberonRelease) =>
      onStage(getPuck().appState.data, release, { onSuccess: () => setOpen(false) }),
  }
}

function StageAction({
  componentKey,
  isPending,
  onStage,
}: {
  componentKey: string
  isPending: boolean
  onStage: (data: Data, release: OberonRelease, options?: { onSuccess?: () => void }) => void
}) {
  const { canStage, releases, open, setOpen, handleClick, handleSelect } = useStageAction({
    componentKey,
    onStage,
  })

  return (
    <>
      <Button
        disabled={!canStage || isPending || releases.length === 0}
        variant="outline"
        onClick={handleClick}
        size="sm"
      >
        Stage
      </Button>
      <StagePickerDialog
        open={open}
        onOpenChange={setOpen}
        componentKey={componentKey}
        releases={releases}
        isPending={isPending}
        onSelect={handleSelect}
      />
    </>
  )
}

export const Header = ({
  componentKey,
  path,
  type,
  isPublished,
  isPending,
  returnTo,
  onSave,
  onStage,
  onPublish,
  onUnpublish,
}: {
  componentKey: string
  path: string
  type: ComponentType
  isPublished: boolean
  isPending: boolean
  returnTo: string | null
  onSave: (data: Data) => void
  onStage: (data: Data, release: OberonRelease, options?: { onSuccess?: () => void }) => void
  onPublish: (data: Data) => void
  onUnpublish: () => void
}) => {
  const { navigate } = useOberonNavigation()
  const getPuck = useGetPuck()
  const title = usePuck((s) => {
    const propsTitle = s.appState.data.root.props?.title
    if (typeof propsTitle === "string" && propsTitle) return propsTitle
    return s.appState.data.root.title || path
  })

  return (
    <Menu title={title} path={type === "page" ? path : undefined}>
      {type === "shared" && (
        <Button variant="outline" size="sm" onClick={() => navigate(returnTo ?? "/cms/library")}>
          {returnTo ? "Back to Page" : "Back to Library"}
        </Button>
      )}
      <Button
        onClick={() => window.open(previewUrl({ path }), "_blank")?.focus()}
        variant="outline"
        size="sm"
      >
        Preview
      </Button>
      {type === "page" && (
        <Button onClick={() => window.open(path, "_blank")?.focus()} variant="outline" size="sm">
          View
        </Button>
      )}
      <Button
        disabled={isPending}
        variant="outline"
        onClick={() => onSave(getPuck().appState.data)}
        size="sm"
      >
        Save
      </Button>
      <StageAction componentKey={componentKey} isPending={isPending} onStage={onStage} />
      {isPublished && (
        <Button disabled={isPending} variant="outline" onClick={onUnpublish} size="sm">
          Unpublish
        </Button>
      )}
      <Button disabled={isPending} onClick={() => onPublish(getPuck().appState.data)} size="sm">
        Publish
      </Button>
    </Menu>
  )
}
