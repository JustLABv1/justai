"use client"

import { Select } from "./panelui/select"

export function VoiceSelect({
  items,
  value,
  label,
  onChange,
}: {
  items: { value: string; label: string }[]
  value: string
  label: string
  onChange: (value: string) => void
}) {
  return (
    <Select
      items={items}
      value={value || null}
      onValueChange={(next) => {
        if (next) onChange(next)
      }}
    >
      <Select.Trigger aria-label={label} className="min-w-0 flex-1">
        <Select.Value placeholder={label} />
      </Select.Trigger>
      <Select.Content>
        {items.map((item) => (
          <Select.Item key={item.value} value={item.value}>
            {item.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  )
}
