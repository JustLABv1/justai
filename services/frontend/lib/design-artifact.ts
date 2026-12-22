export type Artifact = {
  language: string
  name: string
  code: string
  start: number
  end: number
  complete: boolean
}

// Models also write names as attributes, e.g. variant="Modern Enterprise".
function variantName(header: string) {
  const name = header
    .trim()
    .replace(/^\{?\s*[\w-]+\s*[=:]\s*/, "")
    .replace(/^["'\x60]+|["'\x60}]+$/g, "")
    .trim()
  // "variant-dark-glass" is an identifier; show it as "Dark glass".
  if (!/^[a-z\d]+(-[a-z\d]+)+$/.test(name)) return name
  const words = name.replace(/^variant-/, "").replaceAll("-", " ")
  return words[0].toUpperCase() + words.slice(1)
}

export function artifacts(text: string, partial = false): Artifact[] {
  const blocks: Artifact[] = []
  const fence = /^\x60{3}([\w+#.-]+)[ \t]*([^\n]*)\n/gm
  const close = /^\x60{3}[ \t]*\r?$/gm
  let match: RegExpExecArray | null
  while ((match = fence.exec(text))) {
    const start = fence.lastIndex
    close.lastIndex = start
    const closing = close.exec(text)
    if (!closing && !partial) break
    const end = closing ? Math.max(start, closing.index - 1) : text.length
    const language = match[1].toLowerCase()
    blocks.push({
      language,
      name:
        variantName(match[2]) ||
        (["tsx", "jsx", "react"].includes(language)
          ? "Design"
          : language.toUpperCase()) +
          " " +
          (blocks.length + 1),
      code: text.slice(start, end),
      start,
      end,
      complete: !!closing,
    })
    if (!closing) break
    fence.lastIndex = close.lastIndex
  }
  return blocks
}
export function designFile(file: Artifact) {
  return ["tsx", "jsx", "react"].includes(file.language)
}
export function canvasFiles(text: string, partial = false) {
  return text.trimStart().startsWith("```") &&
    (partial || text.trimEnd().endsWith("```"))
    ? artifacts(text, partial)
    : []
}

export function slidePages(code: string) {
  return code.split(/^---\s*$/m).filter((page) => page.trim())
}

/** Shows a revision in place: it may carry only the variant it changes. */
export function revisedFiles(saved: Artifact[], written: Artifact[]) {
  if (!saved.length || written.length >= saved.length) return written
  const files = [...saved]
  for (const file of written) {
    const index = files.findIndex(({ name }) => name === file.name)
    if (index >= 0) files[index] = file
  }
  return files
}

/** The first slide a revision touched, so the canvas can open on it. */
export function changedSlide(before: string, after: string) {
  const pages = (text: string) => {
    const file = canvasFiles(text)[0]
    return file?.language === "slides" ? slidePages(file.code) : []
  }
  const old = pages(before)
  const next = pages(after)
  const index = next.findIndex((page, i) => page.trim() !== old[i]?.trim())
  return Math.max(0, index < 0 ? next.length - 1 : index)
}

// Small models import several shadcn components from one module. The preview
// accepts that; exported source must name the module that has each component.
export function repairImports(code: string, files: Record<string, string>) {
  const owner = new Map<string, string>()
  for (const [path, source] of Object.entries(files)) {
    const list = source.match(/^export \{([^}]*)\}/m)?.[1] ?? ""
    for (const name of list.split(",").map((part) => part.trim()))
      if (name) owner.set(name, "@/" + path.replace(/\.tsx?$/, ""))
  }
  return code.replace(
    /^import\s*\{([^}]*)\}\s*from\s*["'](@\/components\/ui(?:\/[\w-]+)?)["'];?/gm,
    (_, names: string, module: string) => {
      const groups = new Map<string, string[]>()
      for (const part of names.split(",").map((name) => name.trim())) {
        if (!part) continue
        const target = owner.get(part.split(/\s+as\s+/)[0]) ?? module
        groups.set(target, [...(groups.get(target) ?? []), part])
      }
      return [...groups]
        .map(([from, list]) => `import { ${list.join(", ")} } from "${from}"`)
        .join("\n")
    }
  )
}

export const theme = `@theme {
 --color-background:#fff;--color-foreground:#18181b;--color-card:#fff;--color-card-foreground:#18181b;
 --color-primary:#18181b;--color-primary-foreground:#fff;--color-secondary:#f4f4f5;--color-secondary-foreground:#18181b;
 --color-muted:#f4f4f5;--color-muted-foreground:#71717a;--color-border:#e4e4e7;--color-input:#e4e4e7;
 --color-ring:#a1a1aa;--color-accent:#f4f4f5;--color-accent-foreground:#18181b;--color-destructive:#dc2626;
} @layer base { * {border-color:var(--color-border)} button {cursor:pointer} }`

export function designDocument(runtime: string, code: string) {
  const source = JSON.stringify(code).replaceAll("<", "\\u003c")
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px system-ui} [data-canvas-hover]{outline:2px solid #387aff!important;outline-offset:-2px;cursor:crosshair!important}</style><style type="text/tailwindcss">${theme}</style></head><body><div id="root"></div><script type="application/json" id="compiled">${source}</script><script>${runtime.replace(/<\/script/gi, "<\\/script")}</script></body></html>`
}
