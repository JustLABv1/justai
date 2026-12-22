import { transform } from "sucrase"
import * as React from "react"
import { createRoot } from "react-dom/client"
import * as icons from "lucide-react"
import * as charts from "recharts"
import "@tailwindcss/browser"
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
} catch (error) {
  report(error)
}
