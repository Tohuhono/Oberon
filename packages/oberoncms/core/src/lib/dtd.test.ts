import { describe, expect, expectTypeOf, it } from "@dev/vitest"
import type { SlotComponent } from "@puckeditor/core"
import { createElement } from "react"
import type { ReactNode } from "react"

import {
  AddComponentSchema,
  AddUserSchema,
  defineOberonComponent,
  PuckDataSchema,
  PublishComponentSchema,
  SignInSchema,
  UserSchema,
} from "./dtd"
import { tailwindClassField } from "./tailwind-class-field"

describe("CMS input schemas", { tags: ["ai", "issue-323"] }, () => {
  it.each(["editor@example.com", "editor+cms@example.co.nz"])(
    "accepts valid email %s for users and sign-in",
    (email) => {
      const user = { id: "editor", email, role: "admin" }

      expect(UserSchema.parse(user)).toEqual(user)
      expect(AddUserSchema.parse(user)).toEqual({ email, role: "admin" })
      expect(SignInSchema.parse({ email })).toEqual({ email })
    },
  )

  it.each(["", "editor", "editor@", "@example.com", "editor@example.com ", null, 123])(
    "rejects invalid email %s for users and sign-in",
    (email) => {
      const user = { id: "editor", email, role: "admin" }

      expect(UserSchema.safeParse(user).success).toBe(false)
      expect(AddUserSchema.safeParse(user).success).toBe(false)
      expect(SignInSchema.safeParse({ email }).success).toBe(false)
    },
  )

  it("preserves arbitrary page data fields", () => {
    const data = {
      content: [{ type: "Heading", props: { id: "heading", title: "Test" } }],
      root: { props: { title: "Test page" } },
      custom: { enabled: true, values: [1, null, "value"] },
    }

    expect(PuckDataSchema.parse(data)).toEqual(data)
  })

  it.each([null, [], "content", 123])("rejects non-object page data %s", (data) => {
    expect(PuckDataSchema.safeParse(data).success).toBe(false)
  })
})

describe("defineOberonComponent", { tags: ["ai", "feature-component-typing"] }, () => {
  it("infers text and slot props from fields while preserving Puck props", () => {
    const component = defineOberonComponent({
      fields: {
        className: {
          type: "text",
        },
        content: {
          type: "slot",
        },
      },
      render: ({ className, content: Content, id, puck, editMode }) => {
        expectTypeOf(className).toEqualTypeOf<string | undefined>()
        expectTypeOf(Content).toEqualTypeOf<SlotComponent>()
        expectTypeOf(id).toEqualTypeOf<string>()
        expectTypeOf(puck).toBeObject()
        expectTypeOf(editMode).toEqualTypeOf<boolean | undefined>()

        return createElement(
          "div",
          {
            className,
            "data-component-id": id,
            "data-edit-mode": editMode,
          },
          createElement(Content),
          String(Boolean(puck.isEditing)),
        )
      },
    })

    type RenderProps = Parameters<typeof component.render>[0]

    expectTypeOf<RenderProps["className"]>().toEqualTypeOf<string | undefined>()
    expectTypeOf<RenderProps["content"]>().toEqualTypeOf<SlotComponent>()
  })

  it("infers rich text values and content-editable textareas as ReactNode", () => {
    defineOberonComponent({
      fields: {
        body: {
          type: "richtext",
        },
        text: {
          type: "textarea",
          contentEditable: true,
        },
      },
      render: ({ body, text }) => {
        expectTypeOf(body).toEqualTypeOf<ReactNode | undefined>()
        expectTypeOf(text).toEqualTypeOf<ReactNode | undefined>()

        return createElement("div", undefined, body, text)
      },
    })
  })

  it("infers custom fields created with tailwindClassField as string", () => {
    const field = tailwindClassField({ label: "Styles" })
    expect(field.type).toBe("custom")
    expect(field.label).toBe("Styles")

    const component = defineOberonComponent({
      fields: {
        className: field,
      },
      render: ({ className }) => {
        expectTypeOf(className).toEqualTypeOf<string | undefined>()

        return createElement("div", { className })
      },
    })

    type RenderProps = Parameters<typeof component.render>[0]
    expectTypeOf<RenderProps["className"]>().toEqualTypeOf<string | undefined>()
  })

  it("lets render annotations override ambiguous field inference", () => {
    type ImageValue = { url: string } | null

    defineOberonComponent({
      fields: {
        image: {
          type: "custom",
          render: () => createElement("div"),
        },
      },
      render: ({ image }: { image?: ImageValue }) => {
        expectTypeOf(image).toEqualTypeOf<ImageValue | undefined>()

        return image ? createElement("img", { alt: "", src: image.url }) : createElement("div")
      },
    })
  })
})

describe("Component input schemas", { tags: ["ai", "feature-shared-components"] }, () => {
  const data = { content: [], root: { props: { title: "Article", exposures: [] } } }

  it("enforces key namespaces and requires data for Shared components", () => {
    expect(AddComponentSchema.parse({ path: "/articles/first-article", type: "page" })).toEqual({
      path: "/articles/first-article",
      type: "page",
    })
    expect(
      AddComponentSchema.parse({ path: "/articles/first-article", type: "page", data }),
    ).toEqual({
      path: "/articles/first-article",
      type: "page",
      data,
    })
    expect(AddComponentSchema.safeParse({ path: "Article", type: "page", data }).success).toBe(
      false,
    )
    expect(AddComponentSchema.safeParse({ path: "/_shared", type: "page", data }).success).toBe(
      false,
    )
    expect(
      AddComponentSchema.safeParse({ path: "/_shared/article", type: "page", data }).success,
    ).toBe(false)

    expect(AddComponentSchema.parse({ key: "/_shared/article-1", type: "shared", data })).toEqual({
      key: "/_shared/article-1",
      type: "shared",
      data,
    })
    expect(AddComponentSchema.safeParse({ key: "article", type: "shared", data }).success).toBe(
      false,
    )
    expect(
      AddComponentSchema.safeParse({ key: "/_shared/nested/id", type: "shared", data }).success,
    ).toBe(false)
    expect(
      AddComponentSchema.safeParse({ key: "/_shared/article-1", type: "shared" }).success,
    ).toBe(false)
  })

  it("accepts key with optional revisionId or data when publishing a Component", () => {
    expect(PublishComponentSchema.parse({ key: "page-1" })).toEqual({ key: "page-1" })
    expect(PublishComponentSchema.parse({ key: "page-1", revisionId: "rev-1" })).toEqual({
      key: "page-1",
      revisionId: "rev-1",
    })
    expect(PublishComponentSchema.safeParse({ key: "" }).success).toBe(false)
  })
})
