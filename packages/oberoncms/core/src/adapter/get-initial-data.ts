import type { PageData } from "../lib/dtd"

export function getInitialData() {
  return {
    key: "page-home",
    path: "/",
    type: "page" as const,
    data: {
      content: [
        { type: "Welcome", props: { id: "Welcome-1" } },
        { type: "Text", props: { id: "Text-1", text: "Welcome to OberonCMS" } },
      ],
      root: { props: { title: "OberonCMS - Welcome" } },
      zones: {},
    } satisfies PageData,
    updatedAt: new Date(),
    updatedBy: "system",
  }
}

export function getExampleData() {
  return {
    key: "page-example",
    path: "/example",
    type: "page" as const,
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
    } satisfies PageData,
    updatedAt: new Date(),
    updatedBy: "system",
  }
}
