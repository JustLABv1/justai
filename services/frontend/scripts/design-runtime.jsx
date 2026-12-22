import { transform } from "sucrase"
import * as React from "react"
import { createRoot } from "react-dom/client"
import * as icons from "lucide-react"
import * as charts from "recharts"
import "@tailwindcss/browser"
import { blend, readableColor } from "./lib/design-contrast"
// Small models mix up shadcn modules and invent icon names. One wrong import
// must not blank the whole design, so fall back to a neutral stand-in.
function lenient(source, fallback) {
  return new Proxy(source, {
    get: (target, name) =>
      name in target || typeof name !== "string" || !/^[A-Z]/.test(name)
        ? target[name]
        : fallback,
  })
}
const Box = ({ children, className }) => (
  <div className={className}>{children}</div>
)
const kit = lenient(Object.assign({}, ...Object.values(uiKit)), Box)
const modules = {
  react: React,
  "lucide-react": lenient({ ...icons }, icons.Circle),
  recharts: charts,
}
const root = document.getElementById("root")
// Models at times put dark text on a dark button. Repair only text that can
// hardly be read, and only where its background is a known solid color.
function keepReadable() {
  const context = Object.assign(document.createElement("canvas"), {
    width: 1,
    height: 1,
  }).getContext("2d", { willReadFrequently: true })
  const known = new Map()
  const parse = (value) => {
    if (!known.has(value)) {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = value
      context.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
      known.set(value, [r, g, b, a / 255])
    }
    return known.get(value)
  }
  const backgroundOf = (element) => {
    const layers = []
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.backgroundImage !== "none") return null
      const color = parse(style.backgroundColor)
      if (color[3] > 0) layers.push(color)
      if (color[3] === 1) break
      // What lies under a positioned element need not be its parent.
      if (style.position === "absolute" || style.position === "fixed")
        return null
    }
    return layers.reduceRight(
      (under, top) => blend(top, under),
      [255, 255, 255, 1]
    )
  }
  const repaired = new Map()
  const check = () => {
    for (const [element, [color, transition]] of repaired) {
      element.style.color = color
      if (!element.isConnected) repaired.delete(element)
      else {
        const background = backgroundOf(element)
        const fix =
          background &&
          readableColor(parse(getComputedStyle(element).color), background)
        if (fix) element.style.color = fix
        else {
          element.style.transition = transition
          repaired.delete(element)
        }
      }
    }
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const seen = new Set()
    while (texts.nextNode() && seen.size < 3000) {
      const element = texts.currentNode.parentElement
      if (!texts.currentNode.data.trim() || seen.has(element)) continue
      seen.add(element)
      if (repaired.has(element) || !(element instanceof HTMLElement)) continue
      const background = backgroundOf(element)
      if (!background) continue
      const fix = readableColor(
        parse(getComputedStyle(element).color),
        background
      )
      if (!fix) continue
      const { color, transition } = element.style
      repaired.set(element, [color, transition])
      // Without this, the next check would read a color still on its way.
      element.style.transition = "none"
      element.style.color = fix
    }
  }
  let timer
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(check, 250)
  }
  // Tailwind adds its styles to the head once it has seen the classes.
  new MutationObserver(later).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ["class"],
  })
  later()
}
function report(error) {
  const message = document.createElement("pre")
  message.style.cssText = "padding:24px;white-space:pre-wrap;color:#ad3434"
  message.textContent = String(error?.message || error)
  root.replaceChildren(message)
}
let inspect = false,
  hovered
addEventListener("message", (e) => {
  if (e.source !== parent || e.data?.type !== "inspect") return
  inspect = !!e.data.enabled
  if (hovered) hovered.removeAttribute("data-canvas-hover")
})
addEventListener(
  "mouseover",
  (e) => {
    if (!inspect) return
    hovered?.removeAttribute("data-canvas-hover")
    hovered = e.target
    hovered.setAttribute("data-canvas-hover", "")
  },
  true
)
addEventListener(
  "click",
  (e) => {
    if (e.target.closest?.("a")) e.preventDefault()
    if (!inspect) return
    e.preventDefault()
    e.stopImmediatePropagation()
    const el = e.target
    const path = []
    for (
      let node = el;
      node && node !== root && path.length < 7;
      node = node.parentElement
    ) {
      path.unshift(
        node.localName +
          ":nth-child(" +
          (Array.from(node.parentElement.children).indexOf(node) + 1) +
          ")"
      )
    }
    parent.postMessage(
      {
        type: "canvas-selection",
        selector: path.join(" > "),
        label: (
          el.innerText ||
          el.getAttribute("aria-label") ||
          el.localName
        ).slice(0, 100),
      },
      "*"
    )
  },
  true
)
try {
  const exports = {}
  const resolve = (name) => {
    if (name.startsWith("@/components/ui")) return kit
    if (!Object.hasOwn(modules, name))
      throw Error("Unsupported import: " + name)
    return modules[name]
  }
  const compiled = transform(
    JSON.parse(document.getElementById("compiled").textContent),
    { transforms: ["typescript", "jsx", "imports"], production: true }
  ).code
  const run = new Function(
    "require",
    "exports",
    "React",
    compiled + "\n;return exports.default || (typeof App==='function'?App:null)"
  )
  const App = run(resolve, exports, React)
  if (!App) throw Error("Missing export default component")
  createRoot(root, { onUncaughtError: report }).render(<App />)
  keepReadable()
} catch (error) {
  report(error)
}
