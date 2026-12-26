"use client"

import { createUsePuck } from "@puckeditor/core"
import { useQuery } from "@tanstack/react-query"
import { buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"
import { Spinner } from "@tohuhono/ui/spinner"
import { cn } from "@tohuhono/utils"

import { rpc } from "../../lib/rpc-client"
import { isSharedComponentKey, sharedComponentEditorUrl } from "../../lib/shared-components"

const usePuck = createUsePuck()

export function SharedInstancePanel({ path }: { path: string }) {
  const selectedItem = usePuck((state) => state.selectedItem)
  const shared = useQuery(rpc.components.shared.queryOptions())
  if (!selectedItem || !isSharedComponentKey(selectedItem.type)) return null
  if (shared.isPending) return <Spinner />
  if (!shared.data) return null

  const key = selectedItem.type
  return Object.hasOwn(shared.data, key) ? (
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
