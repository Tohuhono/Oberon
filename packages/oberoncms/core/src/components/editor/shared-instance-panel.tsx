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
  if (!instance) return null

  return (
    <div className="mt-4 space-y-2 border-t pt-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <LayersIcon aria-hidden="true" className="text-primary" />
        Custom component
      </h3>
      <p className="text-sm">{instance.title}</p>
      <p className="text-xs text-muted-foreground">
        These Exposed props belong to this instance. The rest of the design stays in the Custom
        component.
      </p>
      {instance.sharedComponent ? (
        <Link
          className={buttonVariants({ variant: "outline", size: "sm" })}
          href={sharedComponentEditorUrl(instance.key, `/cms/edit${path}`)}
        >
          Edit component
        </Link>
      ) : (
        <p className="text-sm">This Custom component is no longer available.</p>
      )}
      <p className="text-xs text-muted-foreground">Your Page draft stays in this browser.</p>
    </div>
  )
}
