"use client"

import { createUsePuck } from "@puckeditor/core"
import { buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"
import { cn } from "@tohuhono/utils"

import { isSharedComponentKey, sharedComponentEditorUrl } from "../../lib/shared-components"

const usePuck = createUsePuck()

export function SharedInstancePanel({ path }: { path: string }) {
  const key = usePuck(({ selectedItem }) =>
    selectedItem && isSharedComponentKey(selectedItem.type) ? selectedItem.type : null,
  )
  const available = usePuck(({ config }) => (key ? Object.hasOwn(config.components, key) : false))
  if (!key) return null

  return available ? (
    <Link
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full")}
      href={sharedComponentEditorUrl(key, `/cms/edit${path}`)}
    >
      Edit component
    </Link>
  ) : (
    <p className="text-sm">This Custom component is no longer available.</p>
  )
}
