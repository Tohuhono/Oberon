import { Render, type Config } from "@puckeditor/core"
import { buttonVariants } from "@tohuhono/ui/button"
import { Link } from "@tohuhono/ui/link"
import { DynamicTailwind } from "@tohuhono/ui/theme"

import { useLocalData } from "../hooks/use-local-data"
import type { OberonEditorComponent, ReleasePreviewContext } from "../lib/dtd"

export function Preview({
  component,
  config,
  release,
}: {
  component: OberonEditorComponent
  config: Config
  release?: ReleasePreviewContext
}) {
  const [draft] = useLocalData(component.key, config)
  const useDraft = !release && component.revisionId === component.latestRevisionId
  const preview = useDraft ? (draft ?? component.data) : component.data

  return (
    <>
      <DynamicTailwind />
      {release && (
        <div
          className="
            flex flex-wrap items-center justify-between gap-2 border-b bg-muted px-4 py-2 text-sm
          "
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Previewing Release: {release.title}</span>
            {release.pages.map((page) => (
              <Link
                key={page.componentKey}
                className={buttonVariants({
                  variant: page.path === component.path ? "default" : "outline",
                  size: "sm",
                })}
                href={`/cms/preview${page.path === "/" ? "" : page.path}?release=${encodeURIComponent(release.id)}`}
              >
                {page.path}
              </Link>
            ))}
          </div>
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/cms/releases">
            Back to Releases
          </Link>
        </div>
      )}
      <Render data={preview} config={config} />
    </>
  )
}
