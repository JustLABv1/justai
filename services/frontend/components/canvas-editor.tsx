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
import {
  $trimSelection,
  restoreLiterals,
  tidyLists,
  transformers,
} from "@/lib/canvas-markdown"
import { CheckListPlugin } from "@lexical/react/LexicalCheckListPlugin"
import { ListPlugin } from "@lexical/react/LexicalListPlugin"
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin"
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin"
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin"
import {
  $getSelection,
  $isRangeSelection,
  $setSelection,
  type RangeSelection,
} from "lexical"

export type Passage = {
  text: string
  replace: (value: string) => void
  format?: (style: "bold" | "italic") => void
}

/** Keep bold text and links for the revision; cells are edited as plain text. */
function selectedMarkdown(range: RangeSelection) {
  const inTable = [range.anchor, range.focus].some((point) =>
    $isTableNode(point.getNode().getTopLevelElement())
  )
  return inTable
    ? range.getTextContent()
    : restoreLiterals($convertSelectionToMarkdownString(transformers, range))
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
            listitemUnchecked:
              "relative -ml-6 list-none pl-6 outline-none before:absolute before:top-1.5 before:left-0 before:size-4 before:cursor-pointer before:rounded before:border before:border-foreground/40 before:content-['']",
            listitemChecked:
              "relative -ml-6 list-none pl-6 text-muted-foreground line-through outline-none before:absolute before:top-1.5 before:left-0 before:flex before:size-4 before:cursor-pointer before:items-center before:justify-center before:rounded before:bg-primary before:text-xs before:text-primary-foreground before:content-['✓']",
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
      <CheckListPlugin />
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
            const range = $trimSelection(selection)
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
          state.read(() =>
            write(restoreLiterals($convertToMarkdownString(transformers)))
          )
        }
      />
    </LexicalComposer>
  )
}
