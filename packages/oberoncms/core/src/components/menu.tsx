import { Button, buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"
import { ModeToggle } from "@tohuhono/ui/mode-toggle"
import { PropsWithChildren } from "react"
import useSWR from "swr"

import { useOberonActions } from "../hooks/use-oberon"

export const Menu = ({
  title,
  path,
  children,
}: PropsWithChildren<{
  title?: string
  path?: string
}>) => {
  const { can, signOut } = useOberonActions()

  const { data: showComponents } = useSWR("/can/components", () => can({ action: "components" }))
  const { data: showReleases } = useSWR("/can/releases", () => can({ action: "releases" }))
  const { data: showImages } = useSWR("/can/images", () => can({ action: "images" }))
  const { data: showUsers } = useSWR("/can/users", () => can({ action: "users" }))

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
        <Button size="sm" onClick={() => signOut()}>
          Sign Out
        </Button>
      </div>
    </div>
  )
}
