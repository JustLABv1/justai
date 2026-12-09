/** Model-written numbered bibliographies become inline citations only when
 * both the reference and a complete, safe source link are present. */
export type CitationNode = {
  type: string
  value?: string
  url?: string
  title?: string | null
  identifier?: string
  children?: CitationNode[]
  data?: { hProperties?: Record<string, unknown> }
}

type Source = { title: string; url: string }
const text = (node: CitationNode): string =>
  node.value ?? node.children?.map(text).join("") ?? ""
const safeURL = (url: string) => /^https?:\/\//i.test(url)
const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹"

function bibliography(node: CitationNode): Map<string, Source> | undefined {
  if (node.type !== "paragraph") return
  const sources = new Map<string, Source>()
  let pending = ""
  for (const child of node.children ?? []) {
    if (child.type === "text") {
      pending += child.value ?? ""
    } else if (child.type === "link" && child.url && safeURL(child.url)) {
      const match = pending.match(/^\s*\[(\d+)\]\s*$/)
      if (!match) return
      sources.set(match[1], { title: text(child), url: child.url })
      pending = ""
    } else if (child.type !== "break") {
      return
    }
  }
  return sources.size && !pending.trim() ? sources : undefined
}

export function remarkCitations() {
  return (tree: CitationNode) => {
    const children = tree.children ?? []
    const sources = new Map<string, Source>()
    const footers = new Set<CitationNode>()
    // Only a bibliography at the end may be removed, never a list in prose.
    for (let index = children.length - 1; index >= 0; index--) {
      const entries = bibliography(children[index])
      if (!entries) break
      for (const [id, source] of entries) sources.set(id, source)
      footers.add(children[index])
    }
    for (const node of children) {
      if (node.type !== "footnoteDefinition" || !node.identifier) continue
      const paragraph = node.children?.[0]
      const link = paragraph?.children?.[0]
      if (
        paragraph?.children?.length === 1 &&
        link?.type === "link" &&
        link.url &&
        safeURL(link.url)
      ) {
        sources.set(`footnote:${node.identifier}`, {
          title: text(link),
          url: link.url,
        })
        footers.add(node)
      }
    }
    if (!sources.size) return
    const used = new Set<string>()
    const cite = (id: string): CitationNode => {
      const source = sources.get(id)!
      used.add(id)
      return {
        type: "link",
        url: source.url,
        title: source.title,
        children: [{ type: "text", value: source.title }],
        data: { hProperties: { "data-justai-citation": id } },
      }
    }
    const visit = (node: CitationNode) => {
      if (
        footers.has(node) ||
        ["code", "inlineCode", "link", "inlineMath", "math"].includes(node.type)
      )
        return
      if (!node.children) return
      node.children = node.children.flatMap((child): CitationNode[] => {
        if (
          child.type === "footnoteReference" &&
          sources.has(`footnote:${child.identifier}`)
        ) {
          return [cite(`footnote:${child.identifier}`)]
        }
        if (child.type !== "text") {
          visit(child)
          return [child]
        }
        const value = child.value ?? ""
        const result: CitationNode[] = []
        let start = 0
        for (const match of value.matchAll(/\[(\d+)\]|[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g)) {
          // A single-letter variable or a unit followed by a power is math.
          if (
            !match[1] &&
            /(?:^|[\s(=])[\p{L}\d]$|\d$/u.test(value.slice(0, match.index))
          )
            continue
          const id =
            match[1] ??
            [...match[0]].map((digit) => superscripts.indexOf(digit)).join("")
          if (!sources.has(id)) continue
          const index = match.index!
          if (index > start)
            result.push({ type: "text", value: value.slice(start, index) })
          result.push(cite(id))
          start = index + match[0].length
        }
        if (!start) return [child]
        if (start < value.length)
          result.push({ type: "text", value: value.slice(start) })
        return result
      })
    }
    visit(tree)
    // Keep the bibliography if any source could not be placed in the answer.
    if ([...sources.keys()].every((id) => used.has(id))) {
      tree.children = children.filter((child) => !footers.has(child))
      if (tree.children.at(-1)?.type === "thematicBreak") tree.children.pop()
    }
  }
}
