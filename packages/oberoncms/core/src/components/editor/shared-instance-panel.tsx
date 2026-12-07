"use client"

import { createUsePuck } from "@puckeditor/core"
import { LayersIcon } from "@radix-ui/react-icons"
import { buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"

import type { SharedComponentLibrary } from "../../lib/dtd"
import {
  getSharedComponentTitle,
  isSharedComponentKey,
  sharedComponentEditorUrl,
} from "../../lib/shared-components"

const usePuck = createUsePuck()

function useSelectedSharedInstance(library: SharedComponentLibrary) {
  const selectedItem = usePuck((state) => state.selectedItem)
  if (!selectedItem || !isSharedComponentKey(selectedItem.type)) return null

  const key = selectedItem.type
  const sharedComponent = Object.hasOwn(library, key) ? library[key] : undefined
  return {
    key,
    sharedComponent,
    title: sharedComponent ? getSharedComponentTitle(sharedComponent, key) : key,
  }
}

export function SharedInstancePanel({
  path,
  library,
}: {
  path: string
  library: SharedComponentLibrary
}) {
  const instance = useSelectedSharedInstance(library)
  if (!instance) {
    return (
      <div className="mt-4 rounded-lg border p-3">
        <h3 className="font-semibold">Open Shared components</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Build a design once. Reuse it in Pages and other Shared components.
        </p>
        <Link
          className={buttonVariants({ variant: "outline", size: "sm", className: "mt-3" })}
          href="/cms/library"
        >
          Open Shared components
        </Link>
      </div>
    )
  }

  return (
    <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3">
      <h3 className="flex items-center gap-2 font-semibold">
        <LayersIcon aria-hidden="true" className="text-primary" />
        Shared instance
      </h3>
      <p className="mt-2 text-sm">{instance.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        These Exposed props belong to this instance. The rest of the design stays shared.
      </p>
      {instance.sharedComponent ? (
        <Link
          className={buttonVariants({ variant: "outline", size: "sm", className: "mt-3" })}
          href={sharedComponentEditorUrl(instance.key, `/cms/edit${path}`)}
        >
          Edit Shared source
        </Link>
      ) : (
        <p className="mt-2 text-sm">This Shared component is no longer available.</p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Your Page draft stays in this browser.</p>
    </div>
  )
}
