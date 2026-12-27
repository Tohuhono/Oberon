import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"
import { ModeToggle } from "@tohuhono/ui/mode-toggle"
import { PropsWithChildren } from "react"

import { useCan, useOberonNavigation } from "../hooks/use-oberon"
import { rpc } from "../lib/rpc-client"

function useSignOut() {
  const client = useQueryClient()
  const { navigate } = useOberonNavigation()
  return useMutation(
    rpc.session.signOut.mutationOptions({
      onSuccess: () => {
        client.clear()
        navigate("/cms/login")
      },
    }),
  )
}

export const Menu = ({
  title,
  path,
  children,
}: PropsWithChildren<{
  title?: string
  path?: string
}>) => {
  const signOut = useSignOut()
  const showComponents = useCan({ action: "components" })
  const showReleases = useCan({ action: "releases" })
  const showImages = useCan({ action: "images" })
  const showUsers = useCan({ action: "users" })

  return (
    <div
      className="
        flex w-full items-center justify-between gap-2 bg-sidebar-background p-2
        text-sidebar-foreground
      "
    >
      <div className="flex shrink-0 items-center justify-start gap-1">{children}</div>
      <div className="min-w-0 flex-1 truncate text-center">
        {path ? (
          <a href={path} target="_blank" rel="noreferrer" className="truncate">
            {title || path}
          </a>
        ) : (
          title
        )}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1">
        <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/site">
          Site
        </Link>
        {showComponents && (
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/pages">
            Pages
          </Link>
        )}
        {showComponents && (
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/library">
            Library
          </Link>
        )}
        {showReleases && (
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/releases">
            Releases
          </Link>
        )}
        {showImages && (
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/images">
            Images
          </Link>
        )}
        {showUsers && (
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/users">
            Users
          </Link>
        )}
        <ModeToggle className="h-6" />
        <Button size="sm" disabled={signOut.isPending} onClick={() => signOut.mutate(undefined)}>
          Sign Out
        </Button>
      </div>
    </div>
  )
}
