"use client"

import "@puckeditor/core/puck.css"
import { createUsePuck, Puck } from "@puckeditor/core"
import {
  CardStackPlusIcon,
  CounterClockwiseClockIcon,
  ListBulletIcon,
  MixerHorizontalIcon,
} from "@radix-ui/react-icons"
import { Button } from "@tohuhono/ui/button"
import { cn, isValidKey } from "@tohuhono/utils"
import { useState, type PropsWithChildren, type ReactNode } from "react"

const usePuck = createUsePuck()

const sidebarTabs = {
  components: { label: "Components", Icon: CardStackPlusIcon },
  outline: { label: "Layout", Icon: ListBulletIcon },
  fields: { label: "Page Settings", Icon: MixerHorizontalIcon },
  history: { label: "History", Icon: CounterClockwiseClockIcon },
} as const
export type SidebarTab = keyof typeof sidebarTabs

export const Drawer = ({ children }: PropsWithChildren) => (
  <div className="h-full space-y-1">{children}</div>
)

export const DrawerItem = ({ children }: PropsWithChildren) => (
  <div
    className="
      flex cursor-grab flex-col items-baseline justify-between rounded-sm border
      border-border bg-card px-2 py-1 text-card-foreground shadow-sm
      transition-colors
      hover:bg-accent hover:text-accent-foreground
    "
  >
    {children}
  </div>
)

export const SidebarTabs = ({
  activeTab,
  setActiveTab,
  className,
}: {
  activeTab: SidebarTab
  setActiveTab: (tab: SidebarTab) => void
  className?: string
}) => (
  <div role="tablist" aria-label="Editor tools" className={className}>
    {Object.entries(sidebarTabs).map(([tabValue, { label, Icon }]) => (
      <Button
        key={tabValue}
        role="tab"
        aria-label={label}
        aria-selected={activeTab === tabValue}
        aria-controls={`editor-tool-${tabValue}`}
        title={label}
        variant="tab"
        size="icon"
        onClick={() => isValidKey(tabValue, sidebarTabs) && setActiveTab(tabValue)}
      >
        <Icon className="size-4" />
        <span className="sr-only">{label}</span>
      </Button>
    ))}
  </div>
)

export const useSidebarTab = () => {
  const [activeTab, setActiveTab] = useState<SidebarTab>("fields")

  return { activeTab, setActiveTab }
}

export const SidebarHeading = ({
  activeTab,
  className,
}: {
  activeTab: SidebarTab
  className?: string
}) => {
  const selectedComponent = usePuck(({ selectedItem, config }) =>
    selectedItem
      ? (config.components[selectedItem.type]?.label ?? selectedItem.type)
      : sidebarTabs.fields.label,
  )

  const tabLabel = activeTab === "fields" ? selectedComponent : sidebarTabs[activeTab].label

  return <h3 className={cn(className, "p-2 pl-4")}>{tabLabel}</h3>
}

export const Sidebar = ({
  activeTab,
  className,
  fieldsFooter,
  historyContent,
}: {
  activeTab: SidebarTab
  className?: string
  fieldsFooter?: ReactNode
  historyContent?: ReactNode
}) => {
  return (
    <div className={cn(className, "h-full overflow-auto p-2")}>
      <div id={`editor-tool-${activeTab}`} role="tabpanel">
        {activeTab === "components" && <Puck.Components />}
        {activeTab === "outline" && <Puck.Outline />}
        {activeTab === "fields" && (
          <>
            <Puck.Fields />
            {fieldsFooter}
          </>
        )}
        {activeTab === "history" && historyContent}
      </div>
    </div>
  )
}
