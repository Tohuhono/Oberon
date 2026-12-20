"use client"

import { useGetPuck, createUsePuck, type Data } from "@puckeditor/core"
import { useMutation, useIsMutating } from "@tanstack/react-query"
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

import { reportError, useOberonNavigation, useCan } from "../../hooks/use-oberon"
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
  error,
}: {
  error: Error | null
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
        {error && <p role="alert">{error.message}</p>}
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
  const [stageDialogOpen, setStageDialogOpen] = useState(false)

  const isPending = useIsMutating({ mutationKey: ["editor"] }) > 0
  const save = useMutation({ mutationKey: ["editor"], onError: reportError, mutationFn: onSave })
  const publish = useMutation({
    mutationKey: ["editor"],
    onError: reportError,
    mutationFn: onPublish,
  })
  const unpublish = useMutation({
    mutationKey: ["editor"],
    onError: reportError,
    mutationFn: onUnpublish,
  })
  const stage = useMutation({
    mutationKey: ["editor"],
    onError: (error) => {
      if (!stageDialogOpen) reportError(error)
    },
    mutationFn: (release: OberonRelease) => onStage(getPuck().appState.data, release),
    onSuccess: () => setStageDialogOpen(false),
  })

  const stagedReleases = releases.filter((release) => Object.hasOwn(release.entries, componentKey))
  const directStageTarget =
    stagedReleases.length === 1
      ? stagedReleases[0]
      : stagedReleases.length === 0 && releases.length === 1
        ? releases[0]
        : null

  const handleStageClick = () => {
    if (directStageTarget) {
      stage.mutate(directStageTarget)
      return
    }
    stage.reset()
    setStageDialogOpen(true)
  }

  return {
    navigate,
    title,
    isPending,
    stageDialogOpen,
    stageError: stage.error,
    setStageDialogOpen,
    handleSave: () => save.mutate(getPuck().appState.data),
    handleStageClick,
    handleSelectRelease: stage.mutate,
    handlePublish: () => publish.mutate(getPuck().appState.data),
    handleUnpublish: () => unpublish.mutate(),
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
  const canStage = useCan({ action: "releases", permission: "write" })
  const {
    navigate,
    title,
    isPending,
    stageDialogOpen,
    stageError,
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
          disabled={!canStage || isPending || releases.length === 0}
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
        error={stageError}
        onOpenChange={setStageDialogOpen}
        componentKey={componentKey}
        releases={releases}
        isPending={isPending}
        onSelect={handleSelectRelease}
      />
    </>
  )
}
