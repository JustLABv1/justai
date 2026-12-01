"use client"

import { useEffect, useState, type ReactNode } from "react"
import { LogIn, LogOut, RotateCw } from "lucide-react"

import { useOptionalTranslations } from "@/components/locale-provider"
import { MaintenanceScreen } from "@/components/maintenance-screen"
import { Button } from "@/components/panelui/button"
import {
  useMaintenance,
  usePlatformConfig,
} from "@/components/platform-config"
import type { MaintenanceInfo } from "@/lib/types"

const RECHECK_MS = 30_000

/** Re-reads the public config while the maintenance page is up, so it lifts on its own. */
function useMaintenanceRecheck(active: boolean) {
  const { refresh } = usePlatformConfig()
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, RECHECK_MS)
    return () => window.clearInterval(timer)
  }, [active, refresh])
}

/**
 * The maintenance page inside the workspace, for a signed-in user who is not a
 * platform administrator. `maintenance` may be null for a moment when a request
 * was refused before the public config caught up; the page then shows its
 * default text.
 */
export function WorkspaceMaintenanceScreen({
  maintenance,
  onRetry,
  onSignOut,
}: {
  maintenance: MaintenanceInfo | null
  onRetry: () => void
  onSignOut: () => void
}) {
  const { t } = useOptionalTranslations()
  const { refresh } = usePlatformConfig()
  const [checking, setChecking] = useState(false)
  useMaintenanceRecheck(true)

  async function retry() {
    setChecking(true)
    try {
      await refresh()
    } finally {
      setChecking(false)
      onRetry()
    }
  }

  return (
    <MaintenanceScreen
      title={maintenance?.title}
      message={maintenance?.message}
      links={maintenance?.links}
      actions={
        <>
          <Button variant="ghost" size="sm" loading={checking} onClick={() => void retry()}>
            <RotateCw aria-hidden="true" className="size-4" />
            {t("Try again")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onSignOut}>
            <LogOut aria-hidden="true" className="size-4" />
            {t("Sign out")}
          </Button>
        </>
      }
    />
  )
}

/**
 * Shows the maintenance page in place of the sign-in form. Platform
 * administrators can still reach the form; the backend refuses everyone else.
 */
export function LoginMaintenanceGate({ children }: { children: ReactNode }) {
  const { t } = useOptionalTranslations()
  const { config } = usePlatformConfig()
  const maintenance = useMaintenance()
  const [adminSignIn, setAdminSignIn] = useState(false)
  const showPage = Boolean(maintenance) && !adminSignIn && !config?.setupRequired
  useMaintenanceRecheck(showPage)

  if (!maintenance || !showPage) return <>{children}</>
  return (
    <MaintenanceScreen
      title={maintenance.title}
      message={maintenance.message}
      links={maintenance.links}
      actions={
        <Button variant="ghost" size="sm" onClick={() => setAdminSignIn(true)}>
          <LogIn aria-hidden="true" className="size-4" />
          {t("Administrator sign-in")}
        </Button>
      }
    />
  )
}
