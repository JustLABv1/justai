import { Check, CircleAlert, SkipForward, X } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"

import { Spinner } from "@/components/panelui/spinner"
import type { TimelineSegmentState } from "@/lib/processing-timeline"
import { cn } from "@/lib/utils"

export function ProcessingStepRow({
  state,
  active = state === "active",
  showSpinner = active,
  index,
  label,
  detail,
  time,
  action,
  children,
  className,
  ...props
}: Omit<ComponentProps<"li">, "children"> & {
  state: TimelineSegmentState
  active?: boolean
  showSpinner?: boolean
  index: number
  label: ReactNode
  detail: ReactNode
  time?: string
  action?: ReactNode
  children?: ReactNode
}) {
  const complete = state === "completed"
  const error = state === "failed"

  return (
    <li
      aria-current={active ? "step" : undefined}
      className={cn(
        "grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 rounded-lg px-2 py-2 motion-safe:transition-colors",
        (time || Boolean(action)) && "grid-cols-[1.25rem_minmax(0,1fr)_auto]",
        active && !error && "bg-primary/8",
        error && "bg-destructive/8",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-5 items-center justify-center text-muted-foreground [&_svg]:size-4",
          complete && "text-success",
          active && !error && "text-primary",
          error && "text-destructive"
        )}
      >
        {error ? (
          <CircleAlert />
        ) : complete ? (
          <Check />
        ) : state === "skipped" ? (
          <SkipForward />
        ) : state === "cancelled" ? (
          <X />
        ) : showSpinner ? (
          <Spinner className="size-4" />
        ) : (
          <span className="text-xs font-semibold tabular-nums">
            {index + 1}
          </span>
        )}
      </span>
      <div className="min-w-0">
        <div
          className={cn(
            "text-sm font-medium",
            !active && !complete && "text-muted-foreground"
          )}
        >
          {label}
        </div>
        <div className="text-xs text-muted-foreground tabular-nums empty:hidden">
          {detail}
        </div>
        {children}
      </div>
      {action ??
        (time ? (
          <span
            className={cn(
              "pt-0.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums",
              active && "font-medium text-primary"
            )}
          >
            {time}
          </span>
        ) : null)}
    </li>
  )
}
