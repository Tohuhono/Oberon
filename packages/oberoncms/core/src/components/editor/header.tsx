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

import { useAsyncAction } from "../../hooks/use-async-action"
import { useOberonNavigation } from "../../hooks/use-oberon"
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

function useEditorHeader({
  componentKey,
  path,
  releases,
  onSave,
  onStage,
  onPublish,
  onUnpublish,
}: {
  componentKey: string
  path: string
  releases: OberonRelease[]
  onSave: (data: Data) => Promise<void>
  onStage: (data: Data, release: OberonRelease) => Promise<void>
  onPublish: (data: Data) => Promise<void>
  onUnpublish: () => Promise<void>
}) {
  const { navigate } = useOberonNavigation()
  const title = usePuck((s) => {
    const propsTitle = s.appState.data.root.props?.title
    if (typeof propsTitle === "string" && propsTitle) return propsTitle
    return s.appState.data.root.title || path
  })
  const getPuck = useGetPuck()
  const { isPending, run } = useAsyncAction()
  const [stageDialogOpen, setStageDialogOpen] = useState(false)

  const stagedReleases = releases.filter((release) => Object.hasOwn(release.entries, componentKey))
  const directStageTarget =
    stagedReleases.length === 1
      ? stagedReleases[0]
      : stagedReleases.length === 0 && releases.length === 1
        ? releases[0]
        : null

  const handleSave = () => run(() => onSave(getPuck().appState.data))
  const handlePublish = () => run(() => onPublish(getPuck().appState.data))
  const handleUnpublish = () => run(onUnpublish)

  const handleStageClick = () => {
    if (directStageTarget) {
      run(() => onStage(getPuck().appState.data, directStageTarget))
      return
    }
    setStageDialogOpen(true)
  }

  const handleSelectRelease = (release: OberonRelease) => {
    run(async () => {
      await onStage(getPuck().appState.data, release)
      setStageDialogOpen(false)
    })
  }

  return {
    navigate,
    title,
    isPending,
    stageDialogOpen,
    setStageDialogOpen,
    handleSave,
    handleStageClick,
    handleSelectRelease,
    handlePublish,
    handleUnpublish,
  }
}

export const Header = ({
  componentKey,
  path,
  type,
  isPublished,
  releases,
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
  releases: OberonRelease[]
  returnTo: string | null
  onSave: (data: Data) => Promise<void>
  onStage: (data: Data, release: OberonRelease) => Promise<void>
  onPublish: (data: Data) => Promise<void>
  onUnpublish: () => Promise<void>
}) => {
  const {
    navigate,
    title,
    isPending,
    stageDialogOpen,
    setStageDialogOpen,
    handleSave,
    handleStageClick,
    handleSelectRelease,
    handlePublish,
    handleUnpublish,
  } = useEditorHeader({
    componentKey,
    path,
    releases,
    onSave,
    onStage,
    onPublish,
    onUnpublish,
  })

  return (
    <>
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
        <Button disabled={isPending} variant="outline" onClick={handleSave} size="sm">
          Save
        </Button>
        <Button
          disabled={isPending || releases.length === 0}
          variant="outline"
          onClick={handleStageClick}
          size="sm"
        >
          Stage
        </Button>
        {isPublished && (
          <Button disabled={isPending} variant="outline" onClick={handleUnpublish} size="sm">
            Unpublish
          </Button>
        )}
        <Button disabled={isPending} onClick={handlePublish} size="sm">
          Publish
        </Button>
      </Menu>
      <StagePickerDialog
        open={stageDialogOpen}
        onOpenChange={setStageDialogOpen}
        componentKey={componentKey}
        releases={releases}
        isPending={isPending}
        onSelect={handleSelectRelease}
      />
    </>
  )
}
