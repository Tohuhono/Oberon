import type { OberonComponentRecord } from "../lib/dtd"

export function getInitialData(): Extract<OberonComponentRecord, { type: "page" }> {
  return {
    key: "/",
    type: "page",
    data: {
      content: [
        { type: "Welcome", props: { id: "Welcome-1" } },
        { type: "Text", props: { id: "Text-1", text: "Welcome to OberonCMS" } },
      ],
      root: { props: { title: "OberonCMS - Welcome" } },
      zones: {},
    },
    updatedAt: new Date(),
    updatedBy: "system",
  }
}

export function getExampleData(): Extract<OberonComponentRecord, { type: "page" }> {
  return {
    key: "/example",
    type: "page",
    data: {
      content: [
        {
          type: "Text",
          props: {
            id: "Example-Text-1",
            text: "This is an example page you can edit or delete.",
          },
        },
      ],
      root: { props: { title: "OberonCMS - Example" } },
      zones: {},
    },
    updatedAt: new Date(),
    updatedBy: "system",
  }
}
