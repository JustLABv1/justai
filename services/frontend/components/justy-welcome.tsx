"use client"

import {
  useEffect,
  useEffectEvent,
  useId,
  useState,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import {
  motion,
  useReducedMotion,
  useMotionValue,
  useSpring,
} from "motion/react"
import { useSearchParams } from "next/navigation"
import { ArrowRight, Brain, Mic, Volume2 } from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Mascot } from "@/components/mascot"
import { useJustySignal } from "./justy-state"
import { ChatBrandMark } from "@/components/chat-brand-mark"
import {
  markJustyIntroduced,
  needsJustyIntroduction,
  useJustySettings,
} from "@/lib/mascot-preference"

const subscribe = () => () => {}
const modes = [
  { id: "thinking", label: "Thinking", icon: Brain, hue: 28 },
  { id: "listening", label: "Listening", icon: Mic, hue: -48 },
  { id: "speaking", label: "Speaking", icon: Volume2, hue: -18 },
] as const
type Mode = (typeof modes)[number]["id"] | "default" | "celebrating"

export function JustyWelcome({
  userId,
  firstName,
  greeting,
  children,
}: {
  userId?: string
  firstName?: string
  greeting: string
  children: ReactNode
}) {
  useJustySignal("inline")
  const { t } = useTranslations()
  const search = useSearchParams()
  const devPreview =
    process.env.NODE_ENV === "development" && search.get("justy") === "1"
  const settings = useJustySettings()
  const disabled = !settings.enabled
  const reduced = useReducedMotion() || settings.reduced
  const layoutId = useId()
  const [preview, setPreview] = useState(false)
  const [mode, setMode] = useState<Mode>("default")
  const pending = useSyncExternalStore(
    subscribe,
    () => !!userId && needsJustyIntroduction(userId),
    () => false
  )
  const [finished, setFinished] = useState(false)
  const open =
    !!userId &&
    (devPreview || !disabled) &&
    (preview || ((devPreview || (settings.intro && pending)) && !finished))
  const replay = useRef<HTMLButtonElement>(null)
  const skip = useRef<HTMLButtonElement>(null)
  const x = useMotionValue(0),
    y = useMotionValue(0)
  const tilt = useSpring(x, { stiffness: 140, damping: 18 })
  const lift = useSpring(y, { stiffness: 140, damping: 18 })
  const hue =
    modes.find((item) => item.id === mode)?.hue ??
    (mode === "celebrating" ? -83 : 0)
  function close() {
    if (userId && !devPreview) markJustyIntroduced(userId)
    setFinished(true)
    setPreview(false)
    setMode("default")
    x.set(0)
    y.set(0)
    requestAnimationFrame(() => replay.current?.focus({ preventScroll: true }))
  }
  const finish = useEffectEvent(close)
  useEffect(() => {
    if (!open || mode !== "celebrating") return
    const timer = window.setTimeout(() => finish(), 480)
    return () => window.clearTimeout(timer)
  }, [open, mode])
  const travel = {
    duration: reduced ? 0 : 0.58,
    ease: [0.22, 1, 0.36, 1] as const,
  }
  const mark = <ChatBrandMark className="size-12 shrink-0" mascot />
  return (
    <>
      <motion.div
        aria-hidden
        initial={false}
        animate={{ opacity: open ? 1 : 0 }}
        transition={travel}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 bg-[#06091c]/85 [mask-image:radial-gradient(ellipse_closest-side,black_45%,transparent_100%)]"
          style={{
            backgroundImage:
              "radial-gradient(ellipse at 50% 40%,#4640cd66,transparent 54%),radial-gradient(ellipse at 25% 60%,#16caf044,transparent 46%)",
            filter: "hue-rotate(" + hue + "deg)",
            transition: reduced ? "none" : "filter .6s",
          }}
        >
          {open &&
            !reduced &&
            Array.from({ length: 32 }, (_, i) => (
              <motion.span
                key={i}
                className="absolute size-0.5 rounded-full bg-white"
                initial={{
                  left: 50 + 48 * Math.cos(i * 2.4) + "%",
                  top: 40 + 38 * Math.sin(i * 2.4) + "%",
                  opacity: 0,
                }}
                animate={{ left: "50%", top: "40%", opacity: [0, 0.8, 0] }}
                transition={{
                  duration: 1.35,
                  delay: i * 0.013,
                  ease: "easeIn",
                }}
              />
            ))}
        </div>
      </motion.div>
      {open ? (
        <div
          className="relative z-10 flex w-full max-w-3xl flex-col items-center text-white"
          onKeyDown={(event) => {
            if (event.key === "Escape") close()
          }}
          onPointerMove={(event) => {
            if (!settings.track || reduced || event.pointerType === "touch")
              return
            const box = event.currentTarget.getBoundingClientRect()
            event.currentTarget.style.setProperty(
              "--look-x",
              ((event.clientX - box.left) / box.width - 0.5) * 12 + "%"
            )
            event.currentTarget.style.setProperty(
              "--look-y",
              ((event.clientY - box.top) / box.height - 0.5) * 40 + "%"
            )
            x.set(((event.clientX - box.left) / box.width - 0.5) * 18)
            y.set(((event.clientY - box.top) / box.height - 0.5) * 12)
          }}
          onPointerLeave={(event) => {
            event.currentTarget.style.removeProperty("--look-x")
            event.currentTarget.style.removeProperty("--look-y")
            x.set(0)
            y.set(0)
          }}
        >
          <motion.div
            layoutId={layoutId}
            transition={travel}
            className="mb-7 size-28 sm:size-32"
          >
            <motion.div
              className="size-full"
              style={{ rotate: tilt, x: tilt, translateY: lift }}
              initial={
                reduced || preview ? false : { opacity: 0, scale: 0.4, y: 24 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ ...travel, delay: reduced || preview ? 0 : 0.32 }}
            >
              <Mascot size="100%" mood={mode} devPreview={devPreview} />
            </motion.div>
          </motion.div>
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...travel, delay: reduced || preview ? 0 : 0.55 }}
            className="flex w-full flex-col items-center"
          >
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {firstName
                ? t("Hey {name}, I’m Justy!", { name: firstName })
                : t("Hi, I’m Justy!")}
            </h2>
            <p
              aria-live="polite"
              className="mt-3 min-h-12 max-w-md text-sm text-balance text-white/80 sm:text-base"
            >
              {mode === "thinking"
                ? t("When I look up, I’m thinking through your question.")
                : mode === "listening"
                  ? t("When you dictate, I glow turquoise.")
                  : mode === "speaking"
                    ? t("My eyes move when I read aloud.")
                    : t("See how I change when we work together.")}
            </p>
            <div
              role="group"
              aria-label={t("Try my animations")}
              className="mt-3 flex flex-wrap justify-center gap-2"
            >
              {modes.map(({ id, label, icon: Icon }) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                  className="flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3 py-2 text-sm transition-colors hover:bg-white/15 aria-pressed:border-white/70 aria-pressed:bg-white/20"
                >
                  <Icon size={16} />
                  {t(label)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="mt-8 flex items-center gap-2 rounded-full bg-white px-6 py-3 font-medium text-slate-950 shadow-lg hover:bg-sky-50"
              onClick={() => (reduced ? close() : setMode("celebrating"))}
            >
              {t("Let’s chat")}
              <ArrowRight size={17} />
            </button>
            <button
              ref={skip}
              type="button"
              onClick={close}
              className="mt-2 rounded-lg px-4 py-2 text-sm text-white/70 hover:text-white"
            >
              {t("Skip")}
            </button>
          </motion.div>
        </div>
      ) : null}
      <motion.div
        hidden={open}
        initial={false}
        animate={{ opacity: open ? 0 : 1 }}
        transition={{ duration: reduced ? 0 : 0.32 }}
        className="z-10 w-full max-w-3xl"
      >
        <div className="mb-5 flex w-full items-center justify-center gap-3 text-left">
          {!open && userId && !disabled ? (
            <motion.button
              ref={replay}
              type="button"
              layoutId={layoutId}
              transition={travel}
              aria-label={t("Meet Justy")}
              title={t("Meet Justy")}
              className="flex size-12 shrink-0 rounded-full"
              onClick={() => {
                setPreview(true)
                requestAnimationFrame(() =>
                  skip.current?.focus({ preventScroll: true })
                )
              }}
            >
              {mark}
            </motion.button>
          ) : !open ? (
            mark
          ) : null}
          <span className="text-2xl font-semibold tracking-[-0.04em]">
            {greeting}
          </span>
        </div>
        {children}
      </motion.div>
    </>
  )
}
