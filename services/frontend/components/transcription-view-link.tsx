"use client"

import { Building2, Check, Copy, Eye, Link2Off, RefreshCw } from "lucide-react"
import { useEffect, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import { Share } from "@/components/panelui/share"
import type { User } from "@/lib/types"
import { api, resolveAPIURL } from "@/lib/api"

type ViewLink = { token: string; createdAt: string }

function viewURL(token: string) {
  return `${window.location.origin}/transcription/view?token=${encodeURIComponent(token)}`
}

type Member = {
  email: string
  role: "view" | "edit"
  userId?: string
  name?: string
  inWorkspace: boolean
  pending: boolean
}
type Sharing = {
  workspaceAccess: "none" | "view" | "edit"
  workspaceName: string
  members: Member[]
}

/**
 * Sharing a transcription: by default the whole workspace can see it; the owner can
 * turn that off or let the workspace edit, invite anyone by email (also from outside
 * the workspace) with a role of their own, and turn on a read-only link for people
 * without an account.
 */
export function ViewLinkButton({
  sessionId,
  owner,
}: {
  sessionId: string
  owner: User
}) {
  const { t } = useTranslations()
  const [open, setOpen] = useState(false)
  const [manageLink, setManageLink] = useState(false)
  const [sharing, setSharing] = useState<Sharing | null>(null)
  const [hasLink, setHasLink] = useState(false)
  const [error, setError] = useState("")
  const [recipients, setRecipients] = useState<string[]>([])
  const base = `/api/v1/transcription/sessions/${sessionId}`
  // Everyone with access opens the transcription itself, in their own workspace.
  const pageURL =
    typeof window === "undefined"
      ? ""
      : `${window.location.origin}${window.location.pathname}`
  const roles = [
    {
      value: "view",
      label: t("Can view"),
      description: t("Read everything, including topic transcripts"),
    },
    {
      value: "edit",
      label: t("Can edit"),
      description: t("Also correct lines, speakers and agenda items"),
    },
  ]
  const workspaceOptions = [
    { value: "none", label: t("No access") },
    ...roles.map(({ value, label }) => ({ value, label })),
  ]
  const memberRoles = [...roles, { value: "remove", label: t("Remove access") }]

  useEffect(() => {
    if (manageLink) return
    let cancelled = false
    Promise.all([
      api.get<Sharing>(base + "/sharing"),
      open
        ? api.get<{ link: ViewLink | null }>(base + "/view-link")
        : Promise.resolve({ link: null }),
    ])
      .then(([result, access]) => {
        if (cancelled) return
        setError("")
        setSharing(result)
        setHasLink(Boolean(access.link))
      })
      .catch(() => {
        if (!cancelled) setError(t("Could not load sharing settings."))
      })
    return () => {
      cancelled = true
    }
  }, [base, open, manageLink, t])

  const change = async (request: Promise<Sharing>, failure: string) => {
    setError("")
    try {
      setSharing(await request)
    } catch {
      setError(failure)
    }
  }
  const people = sharing?.members ?? []

  return (
    <>
      <Share
        open={open}
        onOpenChange={setOpen}
        link={pageURL}
        defaultRole="view"
        onInvite={async ({ emails, role }) => {
          setError("")
          try {
            setSharing(
              await api.post<Sharing>(base + "/members", { emails, role })
            )
            setRecipients(emails)
          } catch (err) {
            setError(
              err instanceof Error && err.message
                ? err.message
                : t("Could not invite. Check the addresses.")
            )
            throw err
          }
        }}
      >
        <Share.Trigger
          aria-label={t("Share transcript")}
          people={[
            {
              name: owner.displayName || owner.email,
              src: owner.avatarUrl ? resolveAPIURL(owner.avatarUrl) : undefined,
            },
            ...people.map((member) => ({ name: member.name || member.email })),
          ]}
        >
          {t("Share")}
        </Share.Trigger>
        <Share.Content title={t("Share transcript")}>
          {sharing ? (
            <>
              <Share.Invite
                roles={roles}
                placeholder={t("Email address, also outside the workspace")}
              />
              <Share.Access
                icon={<Building2 className="size-4" />}
                title={t("Everyone in {value0}", {
                  value0: sharing.workspaceName,
                })}
                description={
                  sharing.workspaceAccess === "none"
                    ? t("Only you and the people listed below")
                    : sharing.workspaceAccess === "edit"
                      ? t("Every member can read and correct it")
                      : t("Every member can read everything")
                }
                options={workspaceOptions}
                value={sharing.workspaceAccess}
                onValueChange={(value) =>
                  void change(
                    api.put<Sharing>(base + "/sharing", {
                      workspaceAccess: value,
                    }),
                    t("Could not change the workspace access.")
                  )
                }
              />
              <Share.People label={t("People with access")}>
                <Share.Person
                  name={owner.displayName || owner.email}
                  src={
                    owner.avatarUrl ? resolveAPIURL(owner.avatarUrl) : undefined
                  }
                  description={owner.email}
                  role={t("Owner")}
                />
                {people.map((member) => (
                  <Share.Person
                    key={member.email}
                    name={member.name || member.email}
                    description={[
                      member.name ? member.email : "",
                      member.pending
                        ? t("Invited, no account yet")
                        : member.inWorkspace
                          ? ""
                          : t("Outside the workspace"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    role={member.role}
                    roles={memberRoles}
                    onRoleChange={(role) => {
                      const path = `${base}/members/${encodeURIComponent(member.email)}`
                      void change(
                        role === "remove"
                          ? api.delete<Sharing>(path)
                          : api.patch<Sharing>(path, { role }),
                        role === "remove"
                          ? t("Could not remove access.")
                          : t("Could not change the role.")
                      )
                    }}
                  />
                ))}
              </Share.People>
              <div className="px-4 py-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setManageLink(true)}
                  className="underline"
                >
                  {t("Read-only link")}
                </button>
                {" · "}
                {hasLink ? t("Anyone with the link can read") : t("Off")}
              </div>
              {recipients.length > 0 && (
                <a
                  className="mx-4 text-sm underline"
                  href={`mailto:?bcc=${encodeURIComponent(recipients.join(","))}&subject=${encodeURIComponent(t("Share transcript"))}&body=${encodeURIComponent(pageURL)}`}
                >
                  {t("Open invitation email")}
                </a>
              )}
            </>
          ) : (
            !error && <Spinner />
          )}
          {error && (
            <p className="px-4 py-2 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          {sharing && (
            <Share.Footer className="flex-wrap gap-2 *:min-w-32 *:whitespace-nowrap">
              <Share.CopyLink copiedLabel={t("Copied")}>
                {t("Copy link")}
              </Share.CopyLink>
              <Share.Send
                pendingLabel={t("Inviting…")}
                successLabel={t("Invited")}
              >
                {t("Invite")}
              </Share.Send>
            </Share.Footer>
          )}
        </Share.Content>
      </Share>
      {manageLink && (
        <ViewLinkDialog
          sessionId={sessionId}
          onClose={() => setManageLink(false)}
        />
      )}
    </>
  )
}

function ViewLinkDialog({
  sessionId,
  onClose,
}: {
  sessionId: string
  onClose: () => void
}) {
  const { t, locale } = useTranslations()
  const [link, setLink] = useState<ViewLink | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    void api
      .get<{ link: ViewLink | null }>(
        `/api/v1/transcription/sessions/${sessionId}/view-link`
      )
      .then((result) => {
        if (!cancelled) setLink(result.link)
      })
      .catch(() => {
        if (!cancelled) setError(t("The link could not be loaded."))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sessionId, t])

  const create = async () => {
    setBusy(true)
    setError("")
    try {
      const result = await api.post<{ link: ViewLink }>(
        `/api/v1/transcription/sessions/${sessionId}/view-link`
      )
      setLink(result.link)
    } catch {
      setError(t("The link could not be created."))
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    setBusy(true)
    setError("")
    try {
      await api.delete(`/api/v1/transcription/sessions/${sessionId}/view-link`)
      setLink(null)
    } catch {
      setError(t("The link could not be turned off."))
    } finally {
      setBusy(false)
    }
  }

  const copy = () => {
    if (!link) return
    void navigator.clipboard
      .writeText(viewURL(link.token))
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => setError(t("Copying is not available here.")))
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Read-only link")}</DialogTitle>
          <DialogDescription>
            {t(
              "Anyone with this link can follow the transcript, the speakers and the agenda items live, without an account. They cannot change anything."
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> {t("Loading…")}
            </p>
          ) : link ? (
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <Input
                  aria-label={t("Read-only link")}
                  className="font-mono text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                  readOnly
                  value={viewURL(link.token)}
                />
                <Button onClick={copy} variant="outline">
                  {copied ? (
                    <Check data-icon="inline-start" />
                  ) : (
                    <Copy data-icon="inline-start" />
                  )}
                  {copied ? t("Copied") : t("Copy")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("Created {value0}", {
                  value0: new Intl.DateTimeFormat(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(link.createdAt)),
                })}
              </p>
            </div>
          ) : (
            <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              {t("There is no read-only link for this session yet.")}
            </p>
          )}
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          {link ? (
            <>
              <Button
                disabled={busy}
                onClick={() => void revoke()}
                variant="outline"
              >
                <Link2Off data-icon="inline-start" /> {t("Turn off")}
              </Button>
              <Button disabled={busy} onClick={() => void create()}>
                <RefreshCw data-icon="inline-start" /> {t("New link")}
              </Button>
            </>
          ) : (
            <Button disabled={busy || loading} onClick={() => void create()}>
              <Eye data-icon="inline-start" /> {t("Create link")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
