"use client"

import { createUsePuck } from "@puckeditor/core"
import { buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"
import { cn } from "@tohuhono/utils"

import type { SharedComponentLibrary } from "../../lib/dtd"
import { isSharedComponentKey, sharedComponentEditorUrl } from "../../lib/shared-components"

const usePuck = createUsePuck()

function useSelectedSharedInstance(library: SharedComponentLibrary) {
  const selectedItem = usePuck((state) => state.selectedItem)
  if (!selectedItem || !isSharedComponentKey(selectedItem.type)) return null

  const key = selectedItem.type
  const sharedComponent = Object.hasOwn(library, key) ? library[key] : undefined
  return {
    key,
    sharedComponent,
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

  return instance.sharedComponent ? (
    <Link
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full")}
      href={sharedComponentEditorUrl(instance.key, `/cms/edit${path}`)}
    >
      Edit component
    </Link>
  ) : (
    <p className="text-sm">This Custom component is no longer available.</p>
  )
}
