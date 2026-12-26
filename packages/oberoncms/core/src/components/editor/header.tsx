"use client"

import { useGetPuck, createUsePuck, type Data } from "@puckeditor/core"
import { useQuery } from "@tanstack/react-query"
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
import { rpc } from "../../lib/rpc-client"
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
  resetStage,
  onSave,
  onStage,
  onPublish,
}: {
  componentKey: string
  path: string
  resetStage: () => void
  onSave: (data: Data) => void
  onStage: (
    data: Data,
    release: OberonRelease,
    options?: { onSuccess?: () => void; onError?: (error: Error) => void },
  ) => void
  onPublish: (data: Data) => void
}) {
  const { navigate } = useOberonNavigation()
  const releasesQuery = useQuery(rpc.releases.list.queryOptions())
  const releases = releasesQuery.data?.filter((release) => release.status === "open") ?? []
  const title = usePuck((s) => {
    const propsTitle = s.appState.data.root.props?.title
    if (typeof propsTitle === "string" && propsTitle) return propsTitle
    return s.appState.data.root.title || path
  })
  const getPuck = useGetPuck()
  const [stageDialogOpen, setStageDialogOpen] = useState(false)

  const stagedReleases = releases.filter((release) => Object.hasOwn(release.entries, componentKey))
  const directStageTarget =
    stagedReleases.length === 1
      ? stagedReleases[0]
      : stagedReleases.length === 0 && releases.length === 1
        ? releases[0]
        : null

  const handleStageClick = () => {
    if (directStageTarget) {
      onStage(getPuck().appState.data, directStageTarget, { onError: reportError })
      return
    }
    resetStage()
    setStageDialogOpen(true)
  }

  return {
    navigate,
    title,
    releases,
    stageDialogOpen,
    setStageDialogOpen,
    handleSave: () => onSave(getPuck().appState.data),
    handleStageClick,
    handleSelectRelease: (release: OberonRelease) =>
      onStage(getPuck().appState.data, release, { onSuccess: () => setStageDialogOpen(false) }),
    handlePublish: () => onPublish(getPuck().appState.data),
  }
}

export const Header = ({
  componentKey,
  path,
  type,
  isPublished,
  isPending,
  stageError,
  resetStage,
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
  stageError: Error | null
  resetStage: () => void
  returnTo: string | null
  onSave: (data: Data) => void
  onStage: (
    data: Data,
    release: OberonRelease,
    options?: { onSuccess?: () => void; onError?: (error: Error) => void },
  ) => void
  onPublish: (data: Data) => void
  onUnpublish: () => void
}) => {
  const canStage = useCan({ action: "releases", permission: "write" })
  const {
    navigate,
    title,
    releases,
    stageDialogOpen,
    setStageDialogOpen,
    handleSave,
    handleStageClick,
    handleSelectRelease,
    handlePublish,
  } = useEditorHeader({
    componentKey,
    path,
    resetStage,
    onSave,
    onStage,
    onPublish,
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
          <Button disabled={isPending} variant="outline" onClick={onUnpublish} size="sm">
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
