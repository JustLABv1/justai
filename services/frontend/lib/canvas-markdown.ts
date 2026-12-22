import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  TRANSFORMERS,
  type MultilineElementTransformer,
  type Transformer,
} from "@lexical/markdown"
import {
  HorizontalRuleNode,
  $createHorizontalRuleNode,
  $isHorizontalRuleNode,
} from "@lexical/react/LexicalHorizontalRuleNode"
import {
  $createTableCellNode,
  $createTableNode,
  $createTableRowNode,
  $isTableNode,
  TableCellHeaderStates,
  TableCellNode,
  TableNode,
  TableRowNode,
  $isTableCellNode,
  $isTableRowNode,
} from "@lexical/table"
import { $isElementNode, type ElementFormatType } from "lexical"

const inline: Transformer[] = [...TRANSFORMERS]
const row = /^\s*\|(.+)\|\s*$/
const divider = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/

function cells(line: string) {
  return line
    .match(row)![1]
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll("\\|", "|"))
}

function alignment(cell: string): ElementFormatType {
  if (cell.startsWith(":") && cell.endsWith(":")) return "center"
  return cell.endsWith(":") ? "right" : cell.startsWith(":") ? "left" : ""
}

const dividers: Partial<Record<ElementFormatType, string>> = {
  center: ":---:",
  right: "---:",
  left: ":---",
}

function cellFormat(cell: TableCellNode): ElementFormatType {
  const first = cell.getFirstChild()
  return $isElementNode(first) ? first.getFormatType() : ""
}

function rowCells(item: TableRowNode) {
  return item.getChildren().filter($isTableCellNode)
}

const table: MultilineElementTransformer = {
  type: "multiline-element",
  dependencies: [TableNode, TableRowNode, TableCellNode],
  regExpStart: row,
  export: (node) => {
    if (!$isTableNode(node)) return null
    const rows = node.getChildren().filter($isTableRowNode)
    if (!rows.length) return null
    const lines = rows.map((item) => {
      const values = rowCells(item).map((cell) =>
        $convertToMarkdownString(inline, cell)
          .trim()
          .replace(/\s*\n+\s*/g, "<br>")
          .replace(/(?<!\\)\|/g, "\\|")
      )
      return `| ${values.join(" | ")} |`
    })
    const rule = rowCells(rows[0]).map(
      (cell) => dividers[cellFormat(cell)] ?? "---"
    )
    return [lines[0], `| ${rule.join(" | ")} |`, ...lines.slice(1)].join("\n")
  },
  handleImportAfterStartMatch: ({ lines, rootNode, startLineIndex }) => {
    const rule = lines[startLineIndex + 1]
    if (!rule || !divider.test(rule)) return null
    const formats = cells(rule).map(alignment)
    const node = $createTableNode()
    let end = startLineIndex
    for (let i = startLineIndex; i < lines.length && row.test(lines[i]); i++) {
      end = i
      if (i === startLineIndex + 1) continue
      const values = cells(lines[i])
      const item = $createTableRowNode()
      formats.forEach((format, column) => {
        const cell = $createTableCellNode(
          i === startLineIndex
            ? TableCellHeaderStates.ROW
            : TableCellHeaderStates.NO_STATUS
        )
        $convertFromMarkdownString(values[column] ?? "", inline, cell)
        for (const child of cell.getChildren())
          if ($isElementNode(child)) child.setFormat(format)
        item.append(cell)
      })
      node.append(item)
    }
    rootNode.append(node)
    return [true, end]
  },
  // Tables are imported as a whole; typing a pipe does not start one.
  replace: () => false,
}

export const transformers: Transformer[] = [
  {
    type: "element",
    dependencies: [HorizontalRuleNode],
    regExp: /^(?:---+|\*\*\*+|___+)\s*$/,
    export: (node) => ($isHorizontalRuleNode(node) ? "---" : null),
    replace: (parent) => {
      parent.replace($createHorizontalRuleNode())
    },
  },
  table,
  ...TRANSFORMERS,
]

/** Models pad list markers ("*   item"); the editor would keep the spaces. */
export function tidyLists(markdown: string) {
  let fence = ""
  return markdown
    .split("\n")
    .map((line) => {
      const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
      if (mark) fence = fence ? (mark[0] === fence[0] ? "" : fence) : mark
      return fence
        ? line
        : line.replace(/^(\s*(?:[*+-]|\d+[.)])) {2,3}(?=\S)/, "$1 ")
    })
    .join("\n")
}
