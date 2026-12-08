"use client"

import type { ComponentType, ReactNode } from "react"

import { Select } from "@/components/panelui/select"
import { cn } from "@/lib/utils"

export type SettingsNavItem<T extends string> = {
  id: T
  label: string
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  description?: string
}

export type SettingsNavGroup<T extends string> = {
  label: string
  items: Array<SettingsNavItem<T>>
}

type SettingsLayoutProps<T extends string> = {
  groups: Array<SettingsNavGroup<T>>
  value: T
  onValueChange: (value: T) => void
  /** Accessible name of the section navigation. */
  label: string
  /** Sections reachable by link but not listed in the navigation. */
  hiddenItems?: Array<SettingsNavItem<T>>
  /** Hides the section heading, for sections that bring their own. */
  hideHeading?: boolean
  children: ReactNode
}

/**
 * Settings pages with many sections: a grouped list down the side on wide
 * screens, a grouped select above the content on narrow ones. The chosen
 * section's title and description head the content.
 */
export function SettingsLayout<T extends string>({
  groups,
  value,
  onValueChange,
  label,
  hiddenItems = [],
  hideHeading = false,
  children,
}: SettingsLayoutProps<T>) {
  const items = groups.flatMap((group) => group.items)
  const current =
    items.find((item) => item.id === value) ??
    hiddenItems.find((item) => item.id === value)

  return (
    <div className="flex min-w-0 flex-col gap-6 xl:flex-row xl:items-start xl:gap-10">
      <nav
        aria-label={label}
        className="hidden w-52 shrink-0 xl:sticky xl:top-4 xl:block"
      >
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <p className="px-3 pb-1.5 text-[11px] font-medium tracking-[0.12em] text-muted-foreground/80 uppercase">
                {group.label}
              </p>
              {group.items.map(({ id, label: itemLabel, icon: Icon }) => {
                const active = id === current?.id
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => onValueChange(id)}
                    className={cn(
                      "flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium transition-colors outline-none",
                      "focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-foreground/[0.07] text-foreground"
                        : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
                    )}
                  >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    <span className="truncate">{itemLabel}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </nav>

      <div className="xl:hidden">
        <Select
          value={items.some((item) => item.id === value) ? value : null}
          items={items.map((item) => ({ value: item.id, label: item.label }))}
          onValueChange={(next) => {
            if (next) onValueChange(next as T)
          }}
        >
          <Select.Trigger aria-label={label} className="w-full">
            <Select.Value placeholder={current?.label ?? label} />
          </Select.Trigger>
          <Select.Content>
            {groups.map((group) => (
              <Select.Group key={group.label}>
                <Select.GroupLabel>{group.label}</Select.GroupLabel>
                {group.items.map((item) => (
                  <Select.Item key={item.id} value={item.id}>
                    {item.label}
                  </Select.Item>
                ))}
              </Select.Group>
            ))}
          </Select.Content>
        </Select>
      </div>

      <section
        aria-labelledby={hideHeading ? undefined : "settings-section-title"}
        aria-label={hideHeading ? current?.label : undefined}
        className="@container flex min-w-0 flex-1 flex-col gap-5"
      >
        {!hideHeading && current && (
          <header className="flex flex-col gap-1">
            <h2
              id="settings-section-title"
              className="text-lg font-semibold tracking-tight"
            >
              {current.label}
            </h2>
            {current.description && (
              <p className="max-w-2xl text-sm text-muted-foreground">
                {current.description}
              </p>
            )}
          </header>
        )}
        {children}
      </section>
    </div>
  )
}
