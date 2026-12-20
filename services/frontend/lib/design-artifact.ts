export type Artifact = {
  language: string
  name: string
  code: string
  start: number
  end: number
  complete: boolean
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
        match[2].trim() || language.toUpperCase() + " " + (blocks.length + 1),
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
