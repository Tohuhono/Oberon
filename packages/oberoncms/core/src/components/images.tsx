"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { Image } from "@tohuhono/ui/image"
import { Spinner } from "@tohuhono/ui/spinner"
import { filesize } from "filesize"
import { Fragment } from "react"

import { reportError, useRefresh, useCan } from "../hooks/use-oberon"
import { rpc } from "../lib/rpc-client"

function DeleteImageButton({
  imageKey,
  alt,
  invalidate,
}: {
  imageKey: string
  alt: string
  invalidate: () => Promise<void>
}) {
  const { mutate, isPending } = useMutation(
    rpc.images.delete.mutationOptions({ onSuccess: invalidate, onError: reportError }),
  )
  return (
    <Button
      aria-label={"Delete " + alt}
      variant="destructive"
      size="sm"
      disabled={isPending}
      onClick={() => mutate({ key: imageKey })}
    >
      Delete
    </Button>
  )
}

function ImageRows() {
  const canWrite = useCan({ action: "images", permission: "write" })
  const invalidate = useRefresh(rpc.images.key())
  const list = useQuery(rpc.images.list.queryOptions())
  if (list.isPending) return <Spinner className="col-span-full" />
  const images = list.data ?? []

  return images.map(({ key, alt, size, updatedAt, updatedBy, url }) => (
    <Fragment key={key}>
      <a href={url} target="_blank" rel="noreferrer">
        <Image
          src={url}
          width={28}
          height={28}
          alt={alt}
          className="
            m-0
            lg:m-0
          "
        />
      </a>

      <div>{alt}</div>
      <div>{filesize(size)}</div>
      <div>
        <LocalDate date={updatedAt} />
      </div>
      <div>{updatedBy}</div>
      {canWrite ? <DeleteImageButton alt={alt} imageKey={key} invalidate={invalidate} /> : <span />}
    </Fragment>
  ))
}

export function Images() {
  return (
    <Grid className="grid-cols-[auto_1fr_auto_auto_auto_auto]">
      <GridHeading></GridHeading>
      <GridHeading>Name</GridHeading>
      <GridHeading>Size</GridHeading>
      <GridHeading>Uploaded</GridHeading>
      <GridHeading>By</GridHeading>
      <GridHeading />
      <ImageRows />
    </Grid>
  )
}
