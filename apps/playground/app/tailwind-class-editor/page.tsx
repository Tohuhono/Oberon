"use client"

import { Button } from "@tohuhono/ui/button"
import { ModeToggle } from "@tohuhono/ui/mode-toggle"
import { TailwindClassEditor } from "@tohuhono/ui/tailwind-class-editor"
import { useState } from "react"

const PRESETS = [
  {
    label: "Basic card",
    value: "p-4 w-full border border-solid rounded-lg bg-card text-card-foreground shadow-sm",
  },
  {
    label: "Responsive + dark",
    value:
      "p-4 pt-8 md:p-6 md:dark:p-8 w-full md:w-1/2 border border-t-2 rounded-md flex items-center",
  },
  {
    label: "Conflicts + freeform",
    value: "custom-card hover:p-6 p-2 p-4 border-red-500 border-2 rounded-[10px]",
  },
  {
    label: "Empty",
    value: "",
  },
] as const

export default function TailwindClassEditorPlaygroundPage() {
  const [className, setClassName] = useState<string>(PRESETS[0].value)

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b border-border px-6 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold">Tailwind Class Editor Playground</h1>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setClassName(preset.value)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>
        <ModeToggle />
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        <aside
          aria-label="Tailwind class editor sidebar"
          className="w-full shrink-0 border-b border-border bg-sidebar p-4 md:w-[300px] md:border-r md:border-b-0"
        >
          <TailwindClassEditor value={className} onChange={setClassName} />
        </aside>

        <main className="flex flex-1 flex-col gap-6 p-6">
          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium text-muted-foreground uppercase">
              Emitted className
            </h2>
            <pre className="min-h-12 overflow-x-auto rounded-md border border-border bg-muted p-3 font-mono text-xs text-foreground">
              {className || "(empty)"}
            </pre>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium text-muted-foreground uppercase">Live preview</h2>
            <div className="flex min-h-48 items-center justify-center rounded-md border border-dashed border-border p-8">
              <div className={className}>
                <p className="text-sm font-medium">Preview element</p>
                <p className="text-xs text-muted-foreground">
                  Edit rules in the 300px sidebar or type classes with autocomplete.
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
