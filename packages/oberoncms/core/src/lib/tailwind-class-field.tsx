import type { CustomField } from "@puckeditor/core"

import { TailwindClassEditorField } from "./tailwind-class-field.client"

export type TailwindClassFieldOptions = Omit<CustomField<string | undefined>, "type" | "render"> & {
  placeholder?: string
}

export function tailwindClassField({
  placeholder,
  ...fieldOptions
}: TailwindClassFieldOptions = {}): CustomField<string | undefined> {
  return {
    type: "custom",
    ...fieldOptions,
    render: ({ field, name, value, onChange, readOnly }) => (
      <TailwindClassEditorField
        label={field.label ?? name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        readOnly={readOnly}
      />
    ),
  }
}
