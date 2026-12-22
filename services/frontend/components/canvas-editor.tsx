"use client"

import { CodeNode } from "@lexical/code-core"
import { LinkNode } from "@lexical/link"
import { ListNode, ListItemNode } from "@lexical/list"
import {
  $convertFromMarkdownString,
  $convertSelectionToMarkdownString,
  $convertToMarkdownString,
  $generateNodesFromMarkdownString,
} from "@lexical/markdown"
import { HeadingNode, QuoteNode } from "@lexical/rich-text"
import { LexicalComposer } from "@lexical/react/LexicalComposer"
import { ContentEditable } from "@lexical/react/LexicalContentEditable"
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary"
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin"
import { HorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode"
import { TablePlugin } from "@lexical/react/LexicalTablePlugin"
import {
  $isTableNode,
  TableCellNode,
  TableNode,
  TableRowNode,
} from "@lexical/table"
import { tidyLists, transformers } from "@/lib/canvas-markdown"
import { ListPlugin } from "@lexical/react/LexicalListPlugin"
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin"
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin"
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin"
import {
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  type RangeSelection,
} from "lexical"

export type Passage = {
  text: string
  replace: (value: string) => void
  format?: (style: "bold" | "italic") => void
}

/**
 * A triple click ends at the start of the next block. Replacing that range
 * would glue the next heading onto the revised paragraph.
 */
function trimSelection(selection: RangeSelection) {
  const range = selection.clone()
  const end = range.isBackward() ? range.anchor : range.focus
  const start = range.isBackward() ? range.focus : range.anchor
  const block = end.getNode().getTopLevelElement()
  const first = start.getNode().getTopLevelElement()
  if (end.offset !== 0 || !block || !first || block.is(first)) return range
  const node = end.getNode()
  const atStart =
    node.is(block) ||
    node.is(block.getFirstDescendant()) ||
    !node.getTextContent()
  const last = block.getPreviousSibling()
  if (!atStart || !$isElementNode(last)) return range
  const text = last.getLastDescendant()
  if ($isTextNode(text))
    end.set(text.getKey(), text.getTextContentSize(), "text")
  else end.set(last.getKey(), last.getChildrenSize(), "element")
  return range
}

/** Keep bold text and links for the revision; cells are edited as plain text. */
function selectedMarkdown(range: RangeSelection) {
  const inTable = [range.anchor, range.focus].some((point) =>
    $isTableNode(point.getNode().getTopLevelElement())
  )
  return inTable
    ? range.getTextContent()
    : $convertSelectionToMarkdownString(transformers, range)
}

export function CanvasEditor({
  initial,
  write,
  select,
}: {
  initial: string
  write: (value: string) => void
  select: (value: Passage | null) => void
}) {
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "Canvas",
        nodes: [
          HeadingNode,
          QuoteNode,
          CodeNode,
          ListNode,
          ListItemNode,
          LinkNode,
          HorizontalRuleNode,
          TableNode,
          TableRowNode,
          TableCellNode,
        ],
        onError(error) {
          throw error
        },
        editorState: () => {
          $convertFromMarkdownString(tidyLists(initial), transformers)
          $setSelection(null)
        },
        theme: {
          paragraph: "mb-4",
          heading: {
            h1: "mt-8 mb-5 text-3xl font-semibold tracking-tight leading-tight",
            h2: "mt-7 mb-3 text-2xl font-semibold tracking-tight leading-snug",
            h3: "mt-6 mb-2 text-xl font-semibold",
            h4: "mt-5 mb-2 font-semibold",
            h5: "font-semibold",
            h6: "font-semibold",
          },
          text: {
            bold: "font-bold",
            italic: "italic",
            strikethrough: "line-through",
            code: "rounded bg-muted px-1 font-mono text-sm",
          },
          code: "block whitespace-pre-wrap rounded-lg bg-muted p-4 font-mono text-sm mb-4",
          link: "text-primary underline",
          tableScrollableWrapper: "overflow-x-auto",
          table: "mb-4 w-full border-collapse text-sm",
          tableRow: "border-b border-border",
          tableCell:
            "relative min-w-20 px-3 py-2 text-left align-top [&>p]:mb-0",
          tableCellHeader: "font-semibold",
          quote: "border-l-2 pl-4 text-muted-foreground mb-4",
          list: {
            ol: "list-decimal pl-6 mb-4",
            ul: "list-disc pl-6 mb-4",
            listitem: "mb-1",
            nested: { listitem: "list-none" },
          },
        },
      }}
    >
      <RichTextPlugin
        contentEditable={
          <ContentEditable
            aria-label="Canvas"
            className="min-h-full text-base leading-7 break-words outline-none [&>:first-child]:mt-0 [&>hr]:my-7"
          />
        }
        ErrorBoundary={LexicalErrorBoundary}
      />
      <HistoryPlugin />
      <ListPlugin />
      <TablePlugin hasCellMerge={false} hasHorizontalScroll />
      <MarkdownShortcutPlugin transformers={transformers} />
      <OnChangePlugin
        ignoreHistoryMergeTagChange={false}
        onChange={(state, editor) => {
          state.read(() => {
            const selection = $getSelection()
            if (!selection) return
            if (!$isRangeSelection(selection) || selection.isCollapsed()) {
              select(null)
              return
            }
            const range = trimSelection(selection)
            select({
              text: selectedMarkdown(range),
              format: (style) =>
                editor.update(() => {
                  $setSelection(range.clone())
                  const current = $getSelection()
                  if ($isRangeSelection(current)) current.formatText(style)
                }),
              replace: (value) =>
                editor.update(() => {
                  const current = range.clone()
                  $setSelection(current)
                  if (!value) current.removeText()
                  else
                    current.insertNodes(
                      $generateNodesFromMarkdownString(value, transformers)
                    )
                }),
            })
          })
        }}
      />
      <OnChangePlugin
        ignoreSelectionChange
        ignoreHistoryMergeTagChange={false}
        onChange={(state) =>
          state.read(() => write($convertToMarkdownString(transformers)))
        }
      />
    </LexicalComposer>
  )
}
