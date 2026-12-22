"use client"
import { ToastFeedback } from "@/components/toast-feedback"

import { useTranslations } from "@/components/locale-provider"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react"
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  ImagePlus,
  KeyRound,
  MessageSquare,
  Mic2,
  RefreshCw,
  Sparkles,
  Trash2,
  User,
  Users,
} from "lucide-react"

import { api } from "@/lib/api"
import { EndpointBadge } from "@/components/endpoint-badge"
import { ChatGPTSignIn, chatGPTFlowPrefix } from "@/components/chatgpt-sign-in"
import { OutputTokensField } from "@/components/output-tokens-field"
import { ProviderLogo } from "@/components/provider-logo"
import type { Endpoint, EndpointKind } from "@/lib/types"
import {
  buildEndpointCapabilities,
  defaults,
  isWhisperGateway,
  providerDetails,
  providerHighlights,
  providerSupports,
  providersForKind,
  sortProviders,
  timeoutForProvider,
  type DiscoveredChatModel,
  type EndpointForm,
  type SupportedProvider,
} from "@/lib/endpoint-logic"
import { suggestedOutputTokens } from "@/lib/output-tokens"
import { cn } from "@/lib/utils"
import { Alert as PuAlert } from "@/components/panelui/alert"
import { ChoiceCards } from "@/components/panelui/choice-cards"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Sheet } from "@/components/panelui/sheet"
import { Button } from "@/components/panelui/button"
import { Dialog } from "@/components/panelui/dialog"
import { Field } from "@/components/panelui/field"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Spinner } from "@/components/panelui/spinner"
import { Switch } from "@/components/panelui/switch"

type WizardStep = "provider" | "connection" | "review"

type PreflightState = "idle" | "checking" | "passed" | "failed"

type PreflightResponse = {
  ok: boolean
  configuredModel?: string
  models?: DiscoveredChatModel[]
  checks?: {
    connection?: { ok?: boolean; message?: string }
    models?: { ok?: boolean; message?: string }
  }
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingEndpoint: Endpoint | null
  form: EndpointForm
  setForm: Dispatch<SetStateAction<EndpointForm>>
  update: <K extends keyof EndpointForm>(key: K, value: EndpointForm[K]) => void
  providers: SupportedProvider[]
  endpointPath: string
  canManageOrganization: boolean
  platformAdmin: boolean
  isPlatformCatalog: boolean
  saving: boolean
  notice?: string
  logoFile: File | null
  logoRemoved: boolean
  onLogoChange: (file: File | null) => void
  onLogoRemove: () => void
  onSelectProvider: (value: string | null) => void
  onSave: (event: FormEvent<HTMLFormElement>) => void | Promise<void>
  onClose: () => void
}

const stepOrder: WizardStep[] = ["provider", "connection", "review"]

function displayProvider(provider: SupportedProvider) {
  return provider.name ?? providerDetails[provider.id]?.label ?? provider.id
}

function providerLabel(providers: SupportedProvider[], id: string) {
  const provider = providers.find((item) => item.id === id)
  return provider
    ? displayProvider(provider)
    : (providerDetails[id]?.label ?? id)
}

function modelOptions(models: DiscoveredChatModel[], configured: string) {
  const values = new Map<string, DiscoveredChatModel>()
  for (const model of models) {
    if (model.id?.trim()) values.set(model.id, model)
  }
  if (configured.trim())
    values.set(configured.trim(), { id: configured.trim() })
  return [...values.values()]
}

function formSignature(form: EndpointForm) {
  let credentialHash = 2166136261
  for (let index = 0; index < form.credential.length; index += 1) {
    credentialHash ^= form.credential.charCodeAt(index)
    credentialHash = Math.imul(credentialHash, 16777619)
  }
  return JSON.stringify({
    endpointKind: form.endpointKind,
    providerType: form.providerType,
    scopeType: form.scopeType,
    scopeId: form.scopeId,
    baseUrl: form.baseUrl,
    apiPath: form.apiPath,
    apiVersion: form.apiVersion,
    chatModel: form.chatModel,
    visionModel: form.visionModel,
    embeddingModel: form.embeddingModel,
    imageModel: form.imageModel,
    transcriptionModel: form.transcriptionModel,
    diarizationModel: form.diarizationModel,
    speechModel: form.speechModel,
    realtimeTranscription: form.realtimeTranscription,
    chunkedTranscription: form.chunkedTranscription,
    diarization: form.diarization,
    useForChat: form.useForChat,
    toolCalling: form.toolCalling,
    vision: form.vision,
    credential: `${form.credential.length}:${credentialHash >>> 0}`,
  })
}

function CapabilitySwitch({
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
}: {
  label: string
  description: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <Frame.Row className={cn(disabled && "opacity-55")}>
      <Frame.Content>
        <Frame.Title
          as="p"
          className="overflow-visible! text-clip! whitespace-normal!"
        >
          {label}
        </Frame.Title>
        <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
          {description}
        </Frame.Description>
      </Frame.Content>
      <Frame.Actions>
        <Switch
          aria-label={label}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
        />
      </Frame.Actions>
    </Frame.Row>
  )
}

export function EndpointCreationWizard({
  open,
  onOpenChange,
  editingEndpoint,
  form,
  setForm,
  update,
  providers,
  endpointPath,
  canManageOrganization,
  platformAdmin,
  isPlatformCatalog,
  saving,
  notice,
  logoFile,
  logoRemoved,
  onLogoChange,
  onLogoRemove,
  onSelectProvider,
  onSave,
  onClose,
}: Props) {
  const { t } = useTranslations()

  const [step, setStep] = useState<WizardStep>(
    editingEndpoint ? "review" : "provider"
  )
  const formRef = useRef<HTMLFormElement>(null)
  // Once chosen by hand, the output limit no longer follows the model.
  const outputTokensChosen = useRef(false)
  const pendingAutoSave = useRef(false)
  const [preflightState, setPreflightState] = useState<PreflightState>("idle")
  const [preflightMessage, setPreflightMessage] = useState("")
  const [validationMessage, setValidationMessage] = useState("")
  const [preflightModels, setPreflightModels] = useState<DiscoveredChatModel[]>(
    []
  )
  const [verifiedSignature, setVerifiedSignature] = useState("")
  const [verificationOverride, setVerificationOverride] = useState(false)

  const isEditing = Boolean(editingEndpoint)
  const editingChatEndpointId =
    open && editingEndpoint?.chatModel ? editingEndpoint.id : undefined
  // Editing starts without a connection check, but the hints on the chosen
  // model need its limits. Without them the form works the same.
  useEffect(() => {
    if (!editingChatEndpointId) return
    let active = true
    void api
      .get<{ models?: DiscoveredChatModel[] }>(
        `/api/v1/endpoints/${editingChatEndpointId}/models`
      )
      .then((result) => {
        const models = (result.models ?? []).filter((model) => model.id?.trim())
        if (active) {
          setPreflightModels((current) => (current.length ? current : models))
        }
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [editingChatEndpointId])
  const availableProviders = useMemo(() => {
    // A ChatGPT plan is personal; the platform catalog only holds shared
    // endpoints.
    const matching = providersForKind(providers, form.endpointKind).filter(
      (provider) => provider.id !== "chatgpt" || !isPlatformCatalog
    )
    if (matching.some((provider) => provider.id === form.providerType)) {
      return matching
    }
    const selected = providers.find(
      (provider) => provider.id === form.providerType
    )
    return selected ? [selected, ...matching] : matching
  }, [form.endpointKind, form.providerType, isPlatformCatalog, providers])
  const supports = useCallback(
    (provider: string, capability: string) =>
      providerSupports(providers, provider, capability),
    [providers]
  )
  const capabilities = useMemo(
    () => buildEndpointCapabilities(form, supports),
    [form, supports]
  )
  const signature = useMemo(() => formSignature(form), [form])
  const verificationIsCurrent = verifiedSignature === signature
  const canSave =
    verificationIsCurrent &&
    (preflightState === "passed" || verificationOverride)
  // Wait for the verified model and form state to commit before submitting.
  useEffect(() => {
    if (open && canSave && pendingAutoSave.current) {
      pendingAutoSave.current = false
      formRef.current?.requestSubmit()
    }
  }, [open, canSave, signature])

  const currentIndex = stepOrder.indexOf(step)
  const options = modelOptions(preflightModels, form.chatModel)
  const selectedProvider =
    providerDetails[form.providerType] ?? providerDetails["openai-compatible"]

  /** The output limit for a new endpoint, until someone chooses one. */
  function outputTokensFor(chatModel: string, models: DiscoveredChatModel[]) {
    if (isEditing || outputTokensChosen.current) return {}
    const model = models.find((item) => item.id === chatModel.trim())
    return {
      maxOutputTokens: suggestedOutputTokens(model) ?? defaults.maxOutputTokens,
    }
  }

  function updateModels<K extends keyof EndpointForm>(
    key: K,
    value: EndpointForm[K]
  ) {
    if (key === "maxOutputTokens") outputTokensChosen.current = true
    update(key, value)
    if (key === "chatModel") {
      const limits = outputTokensFor(String(value), preflightModels)
      setForm((current) => ({ ...current, ...limits }))
    }
  }

  /** The provider's name in the current language, used as the default name. */
  function nameFor(providerType: string) {
    return t(providerLabel(providers, providerType))
  }

  /** Whether the name is still a default, so choosing a provider may replace it. */
  function nameUntouched(name: string) {
    const previous = providerLabel(providers, form.providerType)
    return (
      !name.trim() ||
      name === defaults.name ||
      name === previous ||
      name === t(previous)
    )
  }

  function selectKind(endpointKind: EndpointKind) {
    if (isEditing) return
    const firstProvider = sortProviders(
      providersForKind(providers, endpointKind)
    )[0]
    const providerType = firstProvider?.id ?? form.providerType
    const provider = providerDetails[providerType]
    setForm((current) => ({
      ...current,
      name: nameUntouched(current.name) ? nameFor(providerType) : current.name,
      endpointKind,
      providerType,
      baseUrl: provider?.baseUrl ?? current.baseUrl,
      useForChat: endpointKind === "llm",
      diarization: endpointKind === "diarization" || current.diarization,
      timeoutSeconds: timeoutForProvider(providerType, current.timeoutSeconds),
      isDefault: endpointKind === "llm" ? current.isDefault : false,
    }))
  }

  /**
   * Picks a provider and names the endpoint after it, unless the name was
   * already changed by hand.
   */
  function chooseProvider(providerType: string) {
    onSelectProvider(providerType)
    setForm((current) =>
      nameUntouched(current.name)
        ? { ...current, name: nameFor(providerType) }
        : current
    )
  }

  function goTo(nextStep: WizardStep) {
    setValidationMessage("")
    setStep(nextStep)
    if (nextStep === "connection" && nameUntouched(form.name)) {
      update("name", nameFor(form.providerType))
    }
    // Check the connection in the background while the person looks at the
    // last step, so the provider's models are ready to pick.
    if (
      nextStep === "review" &&
      !verificationIsCurrent &&
      preflightState !== "checking"
    ) {
      void checkConnection()
    }
  }

  function nextStep() {
    const next = stepOrder[stepOrder.indexOf(step) + 1]
    if (next) goTo(next)
  }

  function previousStep() {
    const previous = stepOrder[stepOrder.indexOf(step) - 1]
    if (previous) goTo(previous)
  }

  function validateConnectionStep() {
    if (!form.name.trim()) {
      setValidationMessage(
        "Give this endpoint a name so it is easy to find later."
      )
      return false
    }
    if (!form.baseUrl.trim()) {
      setValidationMessage("Add the provider base URL before continuing.")
      return false
    }
    if (
      form.providerType === "chatgpt" &&
      !form.credential.startsWith(chatGPTFlowPrefix) &&
      !(
        editingEndpoint?.providerType === "chatgpt" &&
        editingEndpoint.credentialConfigured
      )
    ) {
      setValidationMessage("Sign in with ChatGPT before continuing.")
      return false
    }
    return true
  }

  function validateConfigureStep() {
    if (form.endpointKind === "diarization" && !capabilities.diarization) {
      setValidationMessage(
        "Diarization needs a supported diarization capability."
      )
      return false
    }
    return true
  }

  function validateBehaviorStep() {
    if (!Number.isFinite(form.timeoutSeconds) || form.timeoutSeconds < 1) {
      setValidationMessage("Timeout must be at least 1 second.")
      return false
    }
    if (!Number.isFinite(form.maxOutputTokens) || form.maxOutputTokens < 1) {
      setValidationMessage("Max output tokens must be at least 1.")
      return false
    }
    if (
      !Number.isFinite(form.temperature) ||
      form.temperature < 0 ||
      form.temperature > 2
    ) {
      setValidationMessage("Temperature must be between 0 and 2.")
      return false
    }
    return true
  }

  function validateBeforeNext() {
    if (step === "connection" && !validateConnectionStep()) return false
    setValidationMessage("")
    return true
  }

  function validateBeforeSave() {
    if (!validateConnectionStep()) return false
    if (!validateConfigureStep()) return false
    if (!validateBehaviorStep()) return false
    setValidationMessage("")
    return true
  }

  async function checkConnection(): Promise<boolean> {
    if (!validateBeforeSave()) return false
    setPreflightState("checking")
    setPreflightMessage("")
    setValidationMessage("")
    setVerificationOverride(false)
    try {
      const result = await api.post<PreflightResponse>(
        `${endpointPath}/preflight`,
        {
          ...form,
          endpointId: editingEndpoint?.id,
          scopeId: form.scopeId.trim() || null,
          capabilities,
        }
      )
      const models = (result.models ?? []).filter((model) => model.id?.trim())
      setPreflightModels(models)
      if (result.ok) {
        setPreflightState("passed")
        setPreflightMessage(
          result.checks?.models?.message ??
            result.checks?.connection?.message ??
            "Provider is reachable."
        )
        const discoveredChatModel =
          (form.endpointKind === "llm" || form.useForChat) &&
          !form.chatModel.trim() &&
          result.configuredModel?.trim()
            ? result.configuredModel
            : (form.endpointKind === "llm" || form.useForChat) &&
                !form.chatModel.trim()
              ? models[0]?.id
              : undefined
        const chatModel = discoveredChatModel ?? form.chatModel
        const verifiedForm = {
          ...form,
          chatModel,
          ...outputTokensFor(chatModel, models),
        }
        setForm(verifiedForm)
        setVerifiedSignature(formSignature(verifiedForm))
        return true
      } else {
        setPreflightState("failed")
        setVerifiedSignature(signature)
        setPreflightMessage(
          result.checks?.connection?.message ??
            t("The provider could not be verified.")
        )
        return false
      }
    } catch (caught) {
      setVerifiedSignature(signature)
      setPreflightState("failed")
      setPreflightMessage(
        caught instanceof Error
          ? caught.message
          : t("The provider could not be verified.")
      )
      return false
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!isEditing && step !== "review") {
      event.preventDefault()
      if (validateBeforeNext()) nextStep()
      return
    }
    if (saving || preflightState === "checking" || !validateBeforeSave()) {
      event.preventDefault()
      return
    }
    if (!canSave) {
      event.preventDefault()
      setPreflightMessage(
        preflightState === "failed"
          ? t(
              "Verification failed. Review the connection or explicitly continue without verification."
            )
          : t("Check the connection before saving this endpoint.")
      )
      return
    }
    void onSave(event)
  }

  /** Save: check the connection first when it has not been checked since the last change. */
  async function saveNow() {
    if (!validateBeforeSave()) return
    if (canSave) {
      formRef.current?.requestSubmit()
      return
    }
    pendingAutoSave.current = true
    if (!(await checkConnection())) pendingAutoSave.current = false
  }

  function saveWithoutVerification() {
    pendingAutoSave.current = true
    continueWithoutVerification()
  }

  function continueWithoutVerification() {
    setVerificationOverride(true)
    setVerifiedSignature(signature)
    setPreflightMessage(
      "You can save this endpoint without a successful preflight. JustAI will use the saved connection as configured."
    )
  }

  const connectionProps = {
    form,
    update,
    providers: availableProviders,
    selectedProvider,
    canManageOrganization,
    platformAdmin,
    isPlatformCatalog,
    isEditing,
    existingLogoUrl: logoRemoved ? undefined : editingEndpoint?.logoUrl,
    editingEndpoint,
    logoFile,
    onLogoChange,
    onLogoRemove,
    onSelectProvider,
    onChangeProvider: isEditing ? undefined : () => goTo("provider"),
  }
  const advancedSettings = (
    <Collapsible>
      <Frame variant="plain">
        <Frame.Header>
          <Frame.Title>{t("Advanced settings")}</Frame.Title>
          <Frame.Description>
            {t("Optional capabilities, API routing and runtime limits.")}
          </Frame.Description>
          <Frame.Action>
            <CollapsibleTrigger
              render={<Button variant="ghost" size="sm" />}
              className="group/advanced"
              aria-label={t("Advanced settings")}
            >
              <ChevronDown
                aria-hidden="true"
                className="size-4 transition-transform group-data-[panel-open]/advanced:rotate-180"
              />
            </CollapsibleTrigger>
          </Frame.Action>
        </Frame.Header>
      </Frame>
      <CollapsibleContent>
        <div className="flex flex-col gap-6 pt-5">
          <ConnectionStep part="advanced" {...connectionProps} />
          <ConfigureStep
            part="advanced"
            compact
            form={form}
            options={options}
            preflightModels={preflightModels}
            setForm={setForm}
            supports={supports}
            update={update}
          />
          <BehaviorStep compact form={form} update={update} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
  const verification = (
    <ReviewStep
      form={form}
      endpointKind={form.endpointKind}
      providerLabel={t(
        displayProvider(
          providers.find((provider) => provider.id === form.providerType) ?? {
            id: form.providerType,
            capabilities: [],
          }
        )
      )}
      logoUrl={logoRemoved ? undefined : editingEndpoint?.logoUrl}
      isEditing={isEditing}
      preflightState={preflightState}
      preflightMessage={preflightMessage}
      validationMessage={validationMessage}
      modelCount={preflightModels.length}
      verificationOverride={verificationOverride}
      verificationIsCurrent={verificationIsCurrent}
      notice={notice}
      onCheck={() => void checkConnection()}
      onContinueWithoutVerification={continueWithoutVerification}
    />
  )
  const stepLabels: Record<WizardStep, string> = {
    provider: t("Provider"),
    connection: t("Connection"),
    review: t("Model & save"),
  }
  const stepDescriptions: Record<WizardStep, string> = {
    provider: t("Which service do you want to connect?"),
    connection: t("How does JustAI reach it, and who may use it?"),
    review: t("Choose the model, check the connection, then save."),
  }

  const validationAlert = validationMessage &&
    (isEditing || step !== "review") && (
      <PuAlert tone="destructive" variant="plain">
        <PuAlert.Title>{t("Check this step")}</PuAlert.Title>
        <PuAlert.Description>{t(validationMessage)}</PuAlert.Description>
      </PuAlert>
    )

  if (isEditing) {
    const failed = preflightState === "failed" && verificationIsCurrent
    return (
      <Sheet open={open} onOpenChange={onOpenChange} side="right">
        <Sheet.Content className="w-[min(40rem,calc(100vw-2*var(--sheet-gap)))]!">
          <Sheet.Header>
            <Sheet.Title>{t("Edit endpoint")}</Sheet.Title>
            <Sheet.Description>
              {form.name || editingEndpoint?.name} · {selectedProvider.label}
            </Sheet.Description>
          </Sheet.Header>
          <form
            className="contents"
            id="endpoint-edit-form"
            onSubmit={handleSubmit}
            ref={formRef}
          >
            <fieldset
              disabled={saving || preflightState === "checking"}
              className="contents"
            >
              <Sheet.Body className="flex flex-col gap-7">
                {validationAlert}
                <ConnectionStep part="core" {...connectionProps} />
                {
                  <section className="flex flex-col gap-4">
                    <h3 className="text-sm font-semibold">{t("Models")}</h3>
                    <ConfigureStep
                      compact
                      form={form}
                      options={options}
                      preflightModels={preflightModels}
                      setForm={setForm}
                      supports={supports}
                      update={updateModels}
                    />
                  </section>
                }
                <AvailabilitySettings form={form} update={update} />
                {advancedSettings}
                {preflightState === "passed" && verificationIsCurrent ? (
                  <PuAlert tone="success" variant="plain">
                    <PuAlert.Description>
                      {t(preflightMessage || "Provider is reachable.")}
                    </PuAlert.Description>
                  </PuAlert>
                ) : failed ? (
                  <PuAlert tone="destructive" variant="plain">
                    <PuAlert.Title>
                      {t("The provider could not be verified.")}
                    </PuAlert.Title>
                    <PuAlert.Description>
                      {preflightMessage}
                    </PuAlert.Description>
                    <PuAlert.Actions>
                      <Button
                        onClick={saveWithoutVerification}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        {t("Save anyway")}
                      </Button>
                    </PuAlert.Actions>
                  </PuAlert>
                ) : null}
                {notice && (
                  <ToastFeedback message={notice} type={"destructive"} />
                )}
              </Sheet.Body>
            </fieldset>
          </form>
          <Sheet.Footer className="sm:flex-row sm:items-center">
            <Button
              disabled={preflightState === "checking" || saving}
              onClick={() => void checkConnection()}
              className="sm:mr-auto"
              type="button"
              variant="outline"
            >
              {preflightState === "checking" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCw data-icon="inline-start" aria-hidden="true" />
              )}
              {t("Test connection")}
            </Button>
            <Button onClick={onClose} type="button" variant="secondary">
              {t("Cancel")}
            </Button>
            <Button
              disabled={saving || preflightState === "checking"}
              onClick={() => void saveNow()}
              type="button"
            >
              {saving ? t("Saving…") : t("Save changes")}
            </Button>
          </Sheet.Footer>
        </Sheet.Content>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Dialog.Content className="sm:max-w-2xl">
        <Dialog.Header
          title={t("Add an endpoint")}
          description={stepDescriptions[step]}
        />
        <form
          className="contents"
          id="endpoint-creation-form"
          onSubmit={handleSubmit}
          ref={formRef}
        >
          <fieldset
            disabled={saving || preflightState === "checking"}
            className="contents"
          >
            <Dialog.Body>
              <nav
                aria-label={t(
                  "Endpoint setup progress: step {value0} of {value1}",
                  { value0: currentIndex + 1, value1: stepOrder.length }
                )}
              >
                <ol className="grid grid-cols-3 gap-2">
                  {stepOrder.map((item, index) => {
                    const done = index < currentIndex
                    const current = index === currentIndex
                    return (
                      <li key={item}>
                        <button
                          type="button"
                          disabled={!done}
                          aria-current={current ? "step" : undefined}
                          onClick={() => goTo(item)}
                          className={cn(
                            "group flex w-full flex-col gap-1.5 rounded-lg text-start outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            done && "cursor-pointer"
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "h-1 w-full rounded-full bg-muted transition-colors",
                              index <= currentIndex && "bg-primary"
                            )}
                          />
                          <span
                            className={cn(
                              "flex items-center gap-1.5 text-xs text-muted-foreground",
                              current && "font-medium text-foreground",
                              done && "group-hover:text-foreground"
                            )}
                          >
                            <span
                              className={cn(
                                "flex size-4 items-center justify-center rounded-full bg-muted text-[10px] tabular-nums",
                                (done || current) &&
                                  "bg-primary text-primary-foreground"
                              )}
                            >
                              {done ? (
                                <CheckCircle2
                                  aria-hidden="true"
                                  className="size-3"
                                />
                              ) : (
                                index + 1
                              )}
                            </span>
                            <span className="truncate">{stepLabels[item]}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </nav>
              {validationAlert}
              {step === "provider" ? (
                <ProviderStep
                  endpointKind={form.endpointKind}
                  providers={sortProviders(
                    providersForKind(providers, form.endpointKind).filter(
                      (provider) =>
                        provider.id !== "chatgpt" || !isPlatformCatalog
                    )
                  )}
                  providerType={form.providerType}
                  onSelectKind={selectKind}
                  onSelectProvider={chooseProvider}
                  onConfirm={() => goTo("connection")}
                />
              ) : step === "connection" ? (
                <>
                  <ConnectionStep part="core" {...connectionProps} />
                  {/* A ChatGPT endpoint can only be checked once signed in. */}
                  {(form.providerType !== "chatgpt" ||
                    form.credential.startsWith(chatGPTFlowPrefix)) && (
                    <ConnectionCheck
                      state={preflightState}
                      current={verificationIsCurrent}
                      message={preflightMessage}
                      modelCount={preflightModels.length}
                      onCheck={() => void checkConnection()}
                    />
                  )}
                </>
              ) : (
                <>
                  {verification}
                  <ConfigureStep
                    compact
                    form={form}
                    options={options}
                    preflightModels={preflightModels}
                    setForm={setForm}
                    supports={supports}
                    update={updateModels}
                  />
                  <AvailabilitySettings form={form} update={update} />
                  {advancedSettings}
                </>
              )}
            </Dialog.Body>
          </fieldset>
        </form>
        <Dialog.Footer>
          <Button onClick={onClose} type="button" variant="secondary">
            {t("Cancel")}
          </Button>
          {currentIndex > 0 && (
            <Button
              disabled={saving || preflightState === "checking"}
              onClick={previousStep}
              type="button"
              variant="ghost"
            >
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              {t("Back")}
            </Button>
          )}
          {step !== "review" ? (
            <Button
              data-justy={`provider-continue-${step}`}
              onClick={() => {
                if (validateBeforeNext()) nextStep()
              }}
              type="button"
            >
              {t("Continue")}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              disabled={saving || preflightState === "checking"}
              onClick={() => void saveNow()}
              type="button"
              data-justy="provider-save"
            >
              {saving ? t("Saving…") : t("Save endpoint")}
            </Button>
          )}
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}

function ProviderStep({
  endpointKind,
  providers,
  providerType,
  onSelectKind,
  onSelectProvider,
  onConfirm,
}: {
  endpointKind: EndpointKind
  providers: SupportedProvider[]
  providerType: string
  onSelectKind: (kind: EndpointKind) => void
  onSelectProvider: (provider: string) => void
  onConfirm: () => void
}) {
  const { t } = useTranslations()

  return (
    <div className="flex flex-col gap-5" data-justy="provider-choice">
      <ChoiceCards
        aria-label={t("What are you connecting?")}
        aspect="16 / 4"
        columns={2}
        onValueChange={(value) => onSelectKind(value as EndpointKind)}
        value={endpointKind}
      >
        <ChoiceCards.Item value="llm">
          <ChoiceCards.Media>
            <MessageSquare aria-hidden="true" className="size-6" />
          </ChoiceCards.Media>
          <ChoiceCards.Label>{t("Language model")}</ChoiceCards.Label>
          <ChoiceCards.Description>
            {t("Chat, vision, embeddings, images, transcription and speech.")}
          </ChoiceCards.Description>
        </ChoiceCards.Item>
        <ChoiceCards.Item value="diarization">
          <ChoiceCards.Media>
            <Mic2 aria-hidden="true" className="size-6" />
          </ChoiceCards.Media>
          <ChoiceCards.Label>{t("Speaker separation")}</ChoiceCards.Label>
          <ChoiceCards.Description>
            {t("Tells speakers apart in transcriptions.")}
          </ChoiceCards.Description>
        </ChoiceCards.Item>
      </ChoiceCards>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t("Provider")}</p>
        <ChoiceCards
          aria-label={t("Provider")}
          aspect="16 / 7"
          className="grid-cols-2 sm:grid-cols-3"
          onValueChange={(value) => onSelectProvider(String(value))}
          value={providerType}
        >
          {providers.map((provider) => {
            const details = providerDetails[provider.id]
            const highlights = providerHighlights(
              provider.capabilities ?? details?.capabilities ?? [],
              3
            )
            return (
              <ChoiceCards.Item
                key={provider.id}
                value={provider.id}
                onDoubleClick={onConfirm}
              >
                <ChoiceCards.Media>
                  <ProviderLogo provider={provider.id} className="size-8" />
                </ChoiceCards.Media>
                <ChoiceCards.Label>
                  {t(displayProvider(provider))}
                </ChoiceCards.Label>
                <ChoiceCards.Description className="line-clamp-2">
                  {highlights.map((label) => t(label)).join(" · ")}
                </ChoiceCards.Description>
              </ChoiceCards.Item>
            )
          })}
        </ChoiceCards>
        <p className="text-xs text-muted-foreground">
          {t(
            providerDetails[providerType]?.description ??
              "Choose the service this endpoint connects to."
          )}
        </p>
      </div>
    </div>
  )
}

function ConnectionCheck({
  state,
  current,
  message,
  modelCount,
  onCheck,
  onSkip,
  successHint,
  idleHint,
}: {
  state: PreflightState
  current: boolean
  message: string
  modelCount: number
  onCheck: () => void
  onSkip?: () => void
  successHint?: string
  idleHint?: string
}) {
  const { t } = useTranslations()
  const passed = state === "passed" && current
  const failed = state === "failed" && current
  return (
    <Frame aria-live="polite">
      <Frame.Panel>
        <Frame.Row className="gap-3 py-3">
          <Frame.Media
            className={cn(
              "size-9 rounded-lg bg-muted text-muted-foreground",
              passed && "bg-success/10 text-success-foreground",
              failed && "bg-destructive/10 text-destructive"
            )}
          >
            {state === "checking" ? (
              <Spinner className="size-4" />
            ) : passed ? (
              <CheckCircle2 aria-hidden="true" className="size-4" />
            ) : failed ? (
              <CircleAlert aria-hidden="true" className="size-4" />
            ) : (
              <RefreshCw aria-hidden="true" className="size-4" />
            )}
          </Frame.Media>
          <Frame.Content>
            <Frame.Title as="p">
              {state === "checking"
                ? t("Checking provider and looking for models…")
                : passed
                  ? modelCount > 0
                    ? t("Connected · {count} models found", {
                        count: modelCount,
                      })
                    : t("Connected")
                  : failed
                    ? t("The provider could not be verified.")
                    : t("Not checked yet")}
            </Frame.Title>
            <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
              {failed
                ? message
                : passed
                  ? (successHint ??
                    t("You can pick one of the models in the next step."))
                  : (idleHint ??
                    t(
                      "Optional now: JustAI also checks it when you continue."
                    ))}
            </Frame.Description>
          </Frame.Content>
          <Frame.Actions>
            {failed && onSkip && (
              <Button type="button" size="sm" variant="ghost" onClick={onSkip}>
                {t("Continue without verification")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCheck}
              disabled={state === "checking"}
            >
              {passed || failed ? t("Check again") : t("Test now")}
            </Button>
          </Frame.Actions>
        </Frame.Row>
      </Frame.Panel>
    </Frame>
  )
}

function ConnectionStep({
  part,
  form,
  update,
  providers,
  selectedProvider,
  canManageOrganization,
  platformAdmin,
  isPlatformCatalog,
  isEditing,
  existingLogoUrl,
  editingEndpoint,
  logoFile,
  onLogoChange,
  onLogoRemove,
  onSelectProvider,
  onChangeProvider,
}: {
  part: "core" | "advanced"
  form: EndpointForm
  update: <K extends keyof EndpointForm>(key: K, value: EndpointForm[K]) => void
  providers: SupportedProvider[]
  selectedProvider: (typeof providerDetails)[string]
  canManageOrganization: boolean
  platformAdmin: boolean
  isPlatformCatalog: boolean
  isEditing: boolean
  existingLogoUrl?: string
  editingEndpoint?: Endpoint | null
  logoFile: File | null
  onLogoChange: (file: File | null) => void
  onLogoRemove: () => void
  onSelectProvider: (value: string | null) => void
  onChangeProvider?: () => void
}) {
  const { t } = useTranslations()
  const logoInputRef = useRef<HTMLInputElement>(null)
  const [logoPreviews, setLogoPreviews] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!logoFile) return
    const key = `${logoFile.name}:${logoFile.size}:${logoFile.lastModified}`
    const reader = new FileReader()
    reader.onload = () =>
      setLogoPreviews((current) => ({
        ...current,
        [key]: String(reader.result),
      }))
    reader.readAsDataURL(logoFile)
    return () => reader.abort()
  }, [logoFile])
  const logoPreview = logoFile
    ? (logoPreviews[
        `${logoFile.name}:${logoFile.size}:${logoFile.lastModified}`
      ] ?? "")
    : ""
  const shownLogo = logoPreview || existingLogoUrl

  const hosted = Boolean(selectedProvider.hosted)
  const chatgpt = form.providerType === "chatgpt"
  const baseUrlField = (
    <Field>
      <Field.Label>{t("Base URL")}</Field.Label>
      <Input
        id="endpoint-url"
        value={form.baseUrl}
        onChange={(event) => update("baseUrl", event.target.value)}
        placeholder={selectedProvider.baseUrl}
        required
      />
      <Field.Description>
        {hosted
          ? t("Change it only for a proxy or a regional address.")
          : t("Where JustAI reaches the service, for example {example}.", {
              example: selectedProvider.baseUrl,
            })}
      </Field.Description>
    </Field>
  )

  if (part === "advanced") {
    return (
      <div className="flex flex-col gap-5">
        <Frame>
          <Frame.Header>
            <Frame.Title>{t("API routing")}</Frame.Title>
            <Frame.Description>
              {t(
                "Optional overrides for custom gateways, proxy paths, and providers that require an API version."
              )}
            </Frame.Description>
          </Frame.Header>
          <Frame.Panel className="p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {hosted && <div className="sm:col-span-2">{baseUrlField}</div>}
              <Field>
                <Field.Label>{t("API path (optional)")}</Field.Label>
                <Input
                  id="endpoint-api-path"
                  value={form.apiPath}
                  onChange={(event) => update("apiPath", event.target.value)}
                  placeholder="/v1"
                />
                <Field.Description>
                  {t("Override the provider's default route.")}
                </Field.Description>
              </Field>
              <Field>
                <Field.Label>{t("API version (optional)")}</Field.Label>
                <Input
                  id="endpoint-api-version"
                  value={form.apiVersion}
                  onChange={(event) => update("apiVersion", event.target.value)}
                  placeholder="2024-06-20"
                />
                <Field.Description>
                  {t("Sent to providers that require a version header.")}
                </Field.Description>
              </Field>
            </div>
          </Frame.Panel>
        </Frame>
      </div>
    )
  }

  const visibilityLabel =
    form.scopeType === "organization"
      ? t("Workspace")
      : form.scopeType === "user"
        ? t("Only me")
        : t("Global (platform admin)")
  const chooseVisibility =
    !isEditing && !isPlatformCatalog && !chatgpt && canManageOrganization
  const currentProvider = providers.find(
    (provider) => provider.id === form.providerType
  ) ?? { id: form.providerType, capabilities: [] }
  const needsKey = !chatgpt && form.providerType !== "mock"
  const showBaseUrl = !hosted && !chatgpt && form.providerType !== "mock"
  const showAccess =
    !chatgpt ||
    (platformAdmin && isPlatformCatalog && form.scopeType !== "global")

  return (
    <div className="flex flex-col gap-4">
      <Frame>
        <Frame.Panel>
          <Frame.Row className="gap-3 py-3">
            <Frame.Media className="size-10 rounded-xl bg-muted">
              <ProviderLogo provider={form.providerType} className="size-6" />
            </Frame.Media>
            <Frame.Content>
              <Frame.Title as="p">
                {t(displayProvider(currentProvider))}
              </Frame.Title>
              <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                {t(selectedProvider.description)}
              </Frame.Description>
            </Frame.Content>
            <Frame.Actions>
              {isEditing ? (
                <Select
                  value={form.providerType}
                  onValueChange={onSelectProvider}
                >
                  <SelectTrigger
                    id="endpoint-provider"
                    aria-label={t("Provider")}
                    className="w-44"
                  >
                    <SelectValue>{t("Change")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {sortProviders(providers).map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        <span className="flex items-center gap-2">
                          <ProviderLogo
                            provider={provider.id}
                            className="size-4"
                          />
                          {t(displayProvider(provider))}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                onChangeProvider && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onChangeProvider}
                  >
                    {t("Change")}
                  </Button>
                )
              )}
            </Frame.Actions>
          </Frame.Row>
        </Frame.Panel>
      </Frame>

      <Frame data-justy="provider-connection">
        <Frame.Header>
          <Frame.Title>{t("Connection")}</Frame.Title>
          <Frame.Description>
            {chatgpt
              ? t("How the endpoint is called in JustAI.")
              : t("How JustAI reaches the service.")}
          </Frame.Description>
        </Frame.Header>
        <Frame.Panel className="flex flex-col gap-4 p-4">
          <Field>
            <Field.Label>{t("Display name")}</Field.Label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="group relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={shownLogo ? t("Replace logo") : t("Choose logo")}
                title={t(
                  "Shown in the model picker. Click the icon to upload your own logo (PNG, JPEG, GIF, WebP or ICO, max. 2 MB)."
                )}
              >
                <EndpointBadge
                  name={form.name || "?"}
                  logoUrl={shownLogo}
                  className="size-9 bg-muted"
                  fallback={
                    <ProviderLogo
                      provider={form.providerType}
                      className="size-4"
                    />
                  }
                />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <ImagePlus aria-hidden="true" className="size-4" />
                </span>
              </button>
              <Input
                id="endpoint-name"
                className="min-w-0 flex-1"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder={
                  form.endpointKind === "diarization"
                    ? t("Speaker service")
                    : t("Team GPT")
                }
                required
              />
              {shownLogo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onLogoRemove}
                  aria-label={t("Remove logo")}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </div>
            <input
              ref={logoInputRef}
              id="endpoint-logo"
              aria-label={t("Logo")}
              type="file"
              className="sr-only"
              accept="image/png,image/jpeg,image/gif,image/webp,image/x-icon,image/vnd.microsoft.icon"
              onChange={(event) => {
                onLogoChange(event.target.files?.[0] ?? null)
                event.target.value = ""
              }}
            />
            <Field.Description>
              {t("Click the icon to use your own logo.")}
            </Field.Description>
          </Field>

          {showBaseUrl && baseUrlField}

          {needsKey && (
            <Field>
              <div className="flex items-center justify-between gap-3">
                <Field.Label>
                  {hosted ? t("API key") : t("API key or token (optional)")}
                </Field.Label>
                {selectedProvider.apiKeyUrl && (
                  <a
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    href={selectedProvider.apiKeyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Create an API key")}
                    <ExternalLink aria-hidden="true" className="size-3" />
                  </a>
                )}
              </div>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="endpoint-key"
                  className="pl-8"
                  type="password"
                  value={form.credential}
                  onChange={(event) => update("credential", event.target.value)}
                  placeholder={
                    isEditing && editingEndpoint?.credentialConfigured
                      ? "••••••••"
                      : (selectedProvider.keyPlaceholder ??
                        t("Stored encrypted by JustAI"))
                  }
                  autoComplete="off"
                />
              </div>
              <Field.Description>
                {isEditing
                  ? t("Leave empty to keep the stored key.")
                  : hosted
                    ? t("Stored encrypted; it is never shown again.")
                    : t(
                        "Leave empty for local runtimes without authentication."
                      )}
              </Field.Description>
            </Field>
          )}
        </Frame.Panel>
      </Frame>

      {chatgpt && (
        <ChatGPTSignIn
          endpointId={
            editingEndpoint?.providerType === "chatgpt"
              ? editingEndpoint.id
              : undefined
          }
          credential={form.credential}
          storedSignIn={Boolean(
            editingEndpoint?.providerType === "chatgpt" &&
            editingEndpoint.credentialConfigured
          )}
          onChange={(credential) => update("credential", credential)}
        />
      )}

      {showAccess && (
        <Frame>
          <Frame.Header>
            <Frame.Title>{t("Who can use it?")}</Frame.Title>
            <Frame.Description>
              {t("This cannot be changed after the endpoint is created.")}
            </Frame.Description>
          </Frame.Header>
          {chooseVisibility ? (
            <Frame.Panel className="p-2">
              <ChoiceCards
                aria-label={t("Visibility")}
                aspect="16 / 4"
                columns={2}
                value={form.scopeType}
                onValueChange={(value) => update("scopeType", String(value))}
              >
                <ChoiceCards.Item value="user">
                  <ChoiceCards.Media>
                    <User aria-hidden="true" className="size-5" />
                  </ChoiceCards.Media>
                  <ChoiceCards.Label>{t("Only me")}</ChoiceCards.Label>
                  <ChoiceCards.Description>
                    {t("A personal endpoint for your own chats.")}
                  </ChoiceCards.Description>
                </ChoiceCards.Item>
                <ChoiceCards.Item value="organization">
                  <ChoiceCards.Media>
                    <Users aria-hidden="true" className="size-5" />
                  </ChoiceCards.Media>
                  <ChoiceCards.Label>{t("Workspace")}</ChoiceCards.Label>
                  <ChoiceCards.Description>
                    {t("Everyone in this workspace can use it.")}
                  </ChoiceCards.Description>
                </ChoiceCards.Item>
              </ChoiceCards>
            </Frame.Panel>
          ) : (
            <Frame.Panel>
              <Frame.Row className="gap-3 py-3">
                <Frame.Media className="size-9 rounded-lg bg-muted text-muted-foreground">
                  {form.scopeType === "organization" ? (
                    <Users aria-hidden="true" className="size-4" />
                  ) : (
                    <User aria-hidden="true" className="size-4" />
                  )}
                </Frame.Media>
                <Frame.Content>
                  <Frame.Title as="p">{visibilityLabel}</Frame.Title>
                  <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                    {form.scopeType === "organization"
                      ? t("Everyone in this workspace can use it.")
                      : form.scopeType === "user"
                        ? t("A personal endpoint for your own chats.")
                        : t("Available across the platform.")}
                  </Frame.Description>
                </Frame.Content>
              </Frame.Row>
            </Frame.Panel>
          )}
          {platformAdmin &&
            isPlatformCatalog &&
            form.scopeType !== "global" && (
              <Frame.Panel className="p-4">
                <Field>
                  <Field.Label>{t("Scope ID")}</Field.Label>
                  <Input
                    id="endpoint-scope-id"
                    value={form.scopeId}
                    onChange={(event) => update("scopeId", event.target.value)}
                    placeholder={t("Organization or user UUID")}
                    required
                    readOnly={isEditing}
                  />
                  <Field.Description>
                    {isEditing
                      ? t("An endpoint's scope is fixed after creation.")
                      : t(
                          "Platform administrators can assign this endpoint to a specific organization or user."
                        )}
                  </Field.Description>
                </Field>
              </Frame.Panel>
            )}
        </Frame>
      )}
    </div>
  )
}

function ConfigureStep({
  form,
  setForm,
  update,
  supports,
  preflightModels,
  options,
  compact = false,
  part = "primary",
}: {
  compact?: boolean
  part?: "primary" | "advanced"
  form: EndpointForm
  setForm: Dispatch<SetStateAction<EndpointForm>>
  update: <K extends keyof EndpointForm>(key: K, value: EndpointForm[K]) => void
  supports: (provider: string, capability: string) => boolean
  preflightModels: DiscoveredChatModel[]
  options: DiscoveredChatModel[]
}) {
  const { t } = useTranslations()

  const chatAvailable = form.endpointKind === "llm" || form.useForChat
  const transcriptionAvailable =
    supports(form.providerType, "realtime-transcription") ||
    supports(form.providerType, "chunked-transcription")
  // A ChatGPT plan sets its own limit and refuses another one.
  const outputTokens = form.providerType !== "chatgpt" && (
    <OutputTokensField
      value={form.maxOutputTokens}
      onChange={(value) => update("maxOutputTokens", value)}
      model={preflightModels.find(
        (model) => model.id === form.chatModel.trim()
      )}
    />
  )
  const hasOptionalModels =
    supports(form.providerType, "vision") ||
    supports(form.providerType, "embeddings") ||
    supports(form.providerType, "image-generation") ||
    transcriptionAvailable ||
    supports(form.providerType, "diarization") ||
    supports(form.providerType, "tts")

  return (
    <div className="flex flex-col gap-5">
      {!compact && (
        <div>
          <p className="text-sm font-medium">
            {form.endpointKind === "diarization"
              ? t("Configure the diarization service")
              : t("Configure models and capabilities")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {form.endpointKind === "diarization"
              ? t(
                  "Choose the speaker-labeling model and decide whether this same endpoint should also handle chat."
                )
              : t(
                  "Chat is the primary LLM capability. Add optional model mappings only when this provider will serve those jobs."
                )}
          </p>
        </div>
      )}

      {part === "primary" &&
        (form.endpointKind === "diarization" ? (
          <Frame>
            <Frame.Header>
              <Frame.Title>{t("Diarization model")}</Frame.Title>
              <Frame.Description>
                {t(
                  "Used to identify anonymous speakers in transcription workflows."
                )}
              </Frame.Description>
            </Frame.Header>
            <Frame.Panel className="p-4">
              <div className="flex flex-col gap-4">
                <Field>
                  <Field.Label>{t("Model or service identifier")}</Field.Label>
                  <Input
                    id="endpoint-diarization-model"
                    value={form.diarizationModel}
                    onChange={(event) =>
                      update("diarizationModel", event.target.value)
                    }
                    placeholder={
                      form.providerType === "pyannote"
                        ? "pyannote/speaker-diarization-3.1"
                        : "gpt-4o-transcribe-diarize"
                    }
                  />
                  <Field.Description>
                    {t(
                      "Pyannote services can leave this empty when the service selects its own loaded pipeline."
                    )}
                  </Field.Description>
                </Field>
                {supports(form.providerType, "chat") && (
                  <CapabilitySwitch
                    label={t("Also use this endpoint for chat")}
                    description={t(
                      "Save it in both the diarization and LLM inventory views."
                    )}
                    checked={form.useForChat}
                    onCheckedChange={(checked) =>
                      setForm((current) => ({
                        ...current,
                        useForChat: checked,
                        isDefault: checked ? current.isDefault : false,
                      }))
                    }
                  />
                )}
                {chatAvailable && (
                  <ModelField
                    id="endpoint-diarization-chat-model"
                    label={t("Chat model (optional)")}
                    value={form.chatModel}
                    onChange={(value) => update("chatModel", value)}
                    options={options}
                    description={t(
                      "Optional chat capability for a dual-purpose endpoint."
                    )}
                    placeholder="e.g. gpt-4o-mini"
                  />
                )}
                {chatAvailable && outputTokens}
              </div>
            </Frame.Panel>
          </Frame>
        ) : (
          <Frame>
            <Frame.Header>
              <Frame.Title>{t("Chat model")}</Frame.Title>
              <Frame.Description>
                {t(
                  "This is the model JustAI uses for chat by default. You can enter it manually or choose from the provider catalog after verification."
                )}
              </Frame.Description>
            </Frame.Header>
            <Frame.Panel className="p-4">
              <div className="flex flex-col gap-4">
                <ModelField
                  id="endpoint-chat-model"
                  label={t("Default chat model")}
                  value={form.chatModel}
                  onChange={(value) => update("chatModel", value)}
                  options={options}
                  description={
                    preflightModels.length > 0
                      ? t("{value0} models available from the latest check.", {
                          value0: preflightModels.length,
                        })
                      : t(
                          "Model discovery happens in the final verification step."
                        )
                  }
                  placeholder="e.g. gpt-4o-mini or gemma-3-27b-it"
                />
                {outputTokens}
              </div>
            </Frame.Panel>
          </Frame>
        ))}

      {part === "advanced" &&
        form.endpointKind === "llm" &&
        hasOptionalModels && (
          <Frame>
            <Frame.Header>
              <Frame.Title>{t("Optional capabilities")}</Frame.Title>
              <Frame.Description>
                {t(
                  "These stay off until you map a model or explicitly enable the capability."
                )}
              </Frame.Description>
            </Frame.Header>
            <Frame.Panel className="p-4">
              <div className="flex flex-col gap-4">
                {supports(form.providerType, "vision") && (
                  <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                    <CapabilitySwitch
                      label={t("Vision / image input")}
                      description={t(
                        "Allow image messages for a vision-capable model."
                      )}
                      checked={form.vision}
                      onCheckedChange={(checked) => update("vision", checked)}
                    />
                    <Field>
                      <Field.Label>{t("Vision model (optional)")}</Field.Label>
                      <Input
                        id="endpoint-vision-model"

                        value={form.visionModel}
                        onChange={(event) =>
                          update("visionModel", event.target.value)
                        }
                        placeholder={t("Reuse chat model")}
                      />
                    </Field>
                  </div>
                )}
                {supports(form.providerType, "embeddings") && (
                  <Field>
                    <Field.Label>{t("Embedding model")}</Field.Label>
                    <Input
                      id="endpoint-embedding-model"
                      value={form.embeddingModel}
                      onChange={(event) =>
                        update("embeddingModel", event.target.value)
                      }
                      placeholder="text-embedding-3-small"
                    />
                    <Field.Description>
                      {t(
                        "Needed when this endpoint should power knowledge search."
                      )}
                    </Field.Description>
                  </Field>
                )}
                {supports(form.providerType, "image-generation") && (
                  <Field>
                    <Field.Label>{t("Image generation model")}</Field.Label>
                    <Input
                      id="endpoint-image-model"
                      value={form.imageModel}
                      onChange={(event) =>
                        update("imageModel", event.target.value)
                      }
                      placeholder="gpt-image-1"
                    />
                    <Field.Description>
                      {t("Used by Image Studio for generation and editing.")}
                    </Field.Description>
                  </Field>
                )}
                {transcriptionAvailable && (
                  <div className="grid gap-4">
                    <Field>
                      <Field.Label>{t("Transcription model")}</Field.Label>
                      <Input
                        id="endpoint-transcription-model"
                        value={form.transcriptionModel}
                        onChange={(event) => {
                          const transcriptionModel = event.target.value
                          const whisperGateway = isWhisperGateway(
                            form.providerType,
                            transcriptionModel
                          )
                          setForm((current) => ({
                            ...current,
                            transcriptionModel,
                            ...(whisperGateway
                              ? {
                                  chunkedTranscription: true,
                                  realtimeTranscription: false,
                                }
                              : {}),
                          }))
                        }}
                        placeholder="whisper-large-v3-turbo"
                      />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {supports(
                        form.providerType,
                        "realtime-transcription"
                      ) && (
                        <CapabilitySwitch
                          label={t("Realtime transcription")}
                          description={t("Native provider WebSocket.")}
                          checked={form.realtimeTranscription}
                          onCheckedChange={(checked) =>
                            setForm((current) => ({
                              ...current,
                              realtimeTranscription: checked,
                              chunkedTranscription: checked
                                ? false
                                : current.chunkedTranscription,
                            }))
                          }
                        />
                      )}
                      {supports(form.providerType, "chunked-transcription") && (
                        <CapabilitySwitch
                          label={t("Chunked HTTP transcription")}
                          description={t("Rolling Whisper windows.")}
                          checked={form.chunkedTranscription}
                          onCheckedChange={(checked) =>
                            setForm((current) => ({
                              ...current,
                              chunkedTranscription: checked,
                              realtimeTranscription: checked
                                ? false
                                : current.realtimeTranscription,
                            }))
                          }
                        />
                      )}
                    </div>
                  </div>
                )}
                {supports(form.providerType, "diarization") && (
                  <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                    <CapabilitySwitch
                      label={t("Speaker diarization")}
                      description={t(
                        "Identify anonymous speakers alongside transcription."
                      )}
                      checked={form.diarization}
                      onCheckedChange={(checked) =>
                        update("diarization", checked)
                      }
                    />
                    <Field>
                      <Field.Label>{t("Diarization model")}</Field.Label>
                      <Input
                        id="endpoint-llm-diarization-model"
                        value={form.diarizationModel}
                        onChange={(event) =>
                          update("diarizationModel", event.target.value)
                        }
                        placeholder="gpt-4o-transcribe-diarize"
                      />
                    </Field>
                  </div>
                )}
                {supports(form.providerType, "tts") && (
                  <Field>
                    <Field.Label>{t("Speech model")}</Field.Label>
                    <Input
                      id="endpoint-speech-model"
                      value={form.speechModel}
                      onChange={(event) =>
                        update("speechModel", event.target.value)
                      }
                      placeholder="gpt-4o-mini-tts"
                    />
                  </Field>
                )}
                {supports(form.providerType, "tool-calling") && (
                  <CapabilitySwitch
                    label={t("Tool calling")}
                    description={t(
                      "Allow approved MCP actions for chat requests."
                    )}
                    checked={form.toolCalling}
                    onCheckedChange={(checked) =>
                      update("toolCalling", checked)
                    }
                  />
                )}
              </div>
            </Frame.Panel>
          </Frame>
        )}
      {part === "advanced" &&
        form.endpointKind === "llm" &&
        !hasOptionalModels && (
          <PuAlert variant="plain">
            <PuAlert.Icon>
              <Sparkles />
            </PuAlert.Icon>
            <PuAlert.Title>
              {t("No optional capabilities available")}
            </PuAlert.Title>
            <PuAlert.Description>
              {t(
                "This provider exposes chat only. You can still verify and save the endpoint with its primary chat model."
              )}
            </PuAlert.Description>
          </PuAlert>
        )}
    </div>
  )
}

function BehaviorStep({
  form,
  update,
  compact = false,
}: {
  compact?: boolean
  form: EndpointForm
  update: <K extends keyof EndpointForm>(key: K, value: EndpointForm[K]) => void
}) {
  const { t } = useTranslations()

  const chatAvailable = form.endpointKind === "llm" || form.useForChat

  return (
    <div className="flex flex-col gap-5">
      {!compact && (
        <div>
          <p className="text-sm font-medium">{t("Set runtime behavior")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "Decide how long JustAI should wait, how chat requests behave, and whether this endpoint participates in routing."
            )}
          </p>
        </div>
      )}

      <Frame>
        <Frame.Header>
          <Frame.Title>{t("Runtime limits")}</Frame.Title>
          <Frame.Description>
            {t(
              "These values apply whenever JustAI routes a request to this endpoint."
            )}
          </Frame.Description>
        </Frame.Header>
        <Frame.Panel className="p-4">
          <div className="flex flex-col gap-4">
            <div
              className={cn("grid gap-4", chatAvailable && "sm:grid-cols-2")}
            >
              <Field>
                <Field.Label>{t("Timeout (seconds)")}</Field.Label>
                <Input
                  id="endpoint-timeout"
                  type="number"
                  min={1}
                  step={1}
                  value={form.timeoutSeconds}
                  onChange={(event) =>
                    update("timeoutSeconds", Number(event.target.value))
                  }
                />
                <Field.Description>
                  {form.providerType === "pyannote"
                    ? t(
                        "Maximum wait for one full-video diarization. 1,800 seconds is the default."
                      )
                    : t("Maximum wait for a single provider request.")}
                </Field.Description>
              </Field>
              {chatAvailable && (
                <>
                  <Field>
                    <Field.Label>{t("Temperature")}</Field.Label>
                    <Input
                      id="endpoint-temperature"
                      type="number"
                      min={0}
                      max={2}
                      step={0.1}
                      value={form.temperature}
                      onChange={(event) =>
                        update("temperature", Number(event.target.value))
                      }
                    />
                    <Field.Description>
                      {t("Lower values make chat responses more predictable.")}
                    </Field.Description>
                  </Field>
                </>
              )}
            </div>
          </div>
        </Frame.Panel>
      </Frame>
    </div>
  )
}

function AvailabilitySettings({
  form,
  update,
}: {
  form: EndpointForm
  update: <K extends keyof EndpointForm>(key: K, value: EndpointForm[K]) => void
}) {
  const { t } = useTranslations()
  const chatAvailable = form.endpointKind === "llm" || form.useForChat
  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t("Availability and defaults")}</Frame.Title>
        <Frame.Description>
          {t(
            "Choose whether this endpoint is available and used by default for new chats."
          )}
        </Frame.Description>
      </Frame.Header>
      <Frame.Panel>
        <CapabilitySwitch
          label={t("Enabled")}
          description={t("Allow this endpoint to be selected by routing.")}
          checked={form.enabled}
          onCheckedChange={(checked) => {
            update("enabled", checked)
            if (!checked) update("isDefault", false)
          }}
        />
        {chatAvailable && (
          <CapabilitySwitch
            label={t("Default chat endpoint")}
            description={
              !form.enabled
                ? t("Enable this endpoint before making it the default.")
                : chatAvailable
                  ? t("Use for new chat sessions.")
                  : t(
                      "Enable chat in the previous step before making this the default."
                    )
            }
            checked={form.isDefault}
            disabled={!chatAvailable || !form.enabled}
            onCheckedChange={(checked) => update("isDefault", checked)}
          />
        )}
      </Frame.Panel>
    </Frame>
  )
}

function ModelField({
  id,
  label,
  value,
  onChange,
  options,
  description,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options: DiscoveredChatModel[]
  description: string
  placeholder: string
}) {
  const { t } = useTranslations()
  return (
    <Field>
      <Field.Label>{label}</Field.Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          className="min-w-0 flex-1"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
        {options.length > 0 && (
          <Select
            value={options.some((model) => model.id === value) ? value : null}
            onValueChange={(next) => {
              if (next) onChange(next)
            }}
          >
            <SelectTrigger aria-label={t("Choose discovered model")}>
              <SelectValue>{t("Browse models")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  {model.name ?? model.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <Field.Description>{description}</Field.Description>
    </Field>
  )
}

function ReviewStep({
  form,
  endpointKind,
  providerLabel,
  logoUrl,
  isEditing,
  preflightState,
  preflightMessage,
  validationMessage,
  modelCount,
  verificationOverride,
  verificationIsCurrent,
  notice,
  onCheck,
  onContinueWithoutVerification,
}: {
  form: EndpointForm
  endpointKind: EndpointKind
  providerLabel: string
  logoUrl?: string
  isEditing: boolean
  preflightState: PreflightState
  preflightMessage: string
  validationMessage: string
  modelCount: number
  verificationOverride: boolean
  verificationIsCurrent: boolean
  notice?: string
  onCheck: () => void
  onContinueWithoutVerification: () => void
}) {
  const { t } = useTranslations()
  const skipped = verificationOverride && verificationIsCurrent
  const modelLabel =
    endpointKind === "diarization"
      ? form.diarizationModel || t("Service-selected pipeline")
      : form.chatModel || t("No model chosen yet")
  const credentialLabel =
    form.providerType === "chatgpt"
      ? form.credential.trim()
        ? t("New ChatGPT sign-in")
        : t("Keep ChatGPT sign-in")
      : form.providerType === "mock"
        ? ""
        : form.credential.trim()
          ? isEditing
            ? t("Replace stored credential")
            : t("New credential entered")
          : isEditing
            ? t("Keep stored credential")
            : t("No credential (local or no auth)")

  return (
    <div className="flex flex-col gap-4">
      {notice && <ToastFeedback message={notice} type={"destructive"} />}

      {validationMessage && (
        <PuAlert tone="destructive" variant="plain">
          <PuAlert.Icon>
            <CircleAlert />
          </PuAlert.Icon>
          <PuAlert.Title>{t("Setup needs attention")}</PuAlert.Title>
          <PuAlert.Description>{t(validationMessage)}</PuAlert.Description>
        </PuAlert>
      )}

      <Frame>
        <Frame.Panel>
          <Frame.Row className="gap-3 py-3">
            <Frame.Media className="size-10 rounded-xl bg-muted">
              <EndpointBadge
                name={form.name || "?"}
                logoUrl={logoUrl}
                className="size-10 rounded-xl"
                fallback={
                  <ProviderLogo
                    provider={form.providerType}
                    className="size-6"
                  />
                }
              />
            </Frame.Media>
            <Frame.Content>
              <Frame.Title as="p">{form.name}</Frame.Title>
              <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
                {[providerLabel, t(scopeLabel(form.scopeType)), credentialLabel]
                  .filter(Boolean)
                  .join(" · ")}
              </Frame.Description>
            </Frame.Content>
            <Frame.Actions>
              <span
                className="max-w-40 truncate rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground"
                title={modelLabel}
              >
                {modelLabel}
              </span>
            </Frame.Actions>
          </Frame.Row>
          {form.baseUrl && form.providerType !== "mock" && (
            <Frame.Row className="py-2.5">
              <Frame.Content>
                <Frame.Description className="font-mono text-xs">
                  {form.baseUrl}
                </Frame.Description>
              </Frame.Content>
            </Frame.Row>
          )}
        </Frame.Panel>
      </Frame>

      <ConnectionCheck
        state={preflightState}
        current={verificationIsCurrent}
        message={
          skipped
            ? t(
                "Verification was skipped by choice. Saving will use the connection exactly as entered."
              )
            : t(preflightMessage || "The provider could not be reached.")
        }
        modelCount={modelCount}
        onCheck={onCheck}
        onSkip={skipped ? undefined : onContinueWithoutVerification}
        successHint={t("Pick the model below, then save.")}
        idleHint={t(
          "Saving checks the connection first. You can also test it here."
        )}
      />
    </div>
  )
}

function scopeLabel(scopeType: string) {
  if (scopeType === "global") return "Platform catalog"
  if (scopeType === "organization") return "Workspace"
  return "Only me"
}
