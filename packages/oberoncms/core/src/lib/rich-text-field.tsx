import type { RichtextField } from "@puckeditor/core"

import { OberonRichTextMenu } from "./rich-text-field.client"

export type OberonRichTextConfig = Omit<RichtextField, "type">

export function oberonRichText(config: OberonRichTextConfig = {}): RichtextField {
  const { options, renderMenu, renderInlineMenu, ...fieldConfig } = config
  const linkOption =
    options?.link === false
      ? false
      : {
          openOnClick: false,
          ...options?.link,
          HTMLAttributes: {
            target: null,
            rel: null,
            ...options?.link?.HTMLAttributes,
          },
        }
  const showLinkControl = linkOption !== false
  const editLinkOnClick = linkOption !== false && !linkOption.openOnClick
  const defaultRenderMenu: NonNullable<RichtextField["renderMenu"]> = function OberonMenu(props) {
    return (
      <OberonRichTextMenu
        {...props}
        showLinkControl={showLinkControl}
        editLinkOnClick={editLinkOnClick}
      />
    )
  }

  return {
    type: "richtext",
    contentEditable: true,
    ...fieldConfig,
    options: {
      horizontalRule: false,
      ...options,
      link: linkOption,
    },
    renderMenu: renderMenu ?? defaultRenderMenu,
    renderInlineMenu: renderInlineMenu ?? defaultRenderMenu,
  }
}
