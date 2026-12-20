"use client"

import { CodeNode } from "@lexical/code-core"
import { LinkNode } from "@lexical/link"
import { ListNode, ListItemNode } from "@lexical/list"
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  $generateNodesFromMarkdownString,
} from "@lexical/markdown"
import { HeadingNode, QuoteNode } from "@lexical/rich-text"
import { LexicalComposer } from "@lexical/react/LexicalComposer"
import { ContentEditable } from "@lexical/react/LexicalContentEditable"
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary"
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin"
import { HorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode"
import { transformers } from "@/lib/canvas-markdown"
import { ListPlugin } from "@lexical/react/LexicalListPlugin"
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin"
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin"
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin"
import { $getSelection, $isRangeSelection, $setSelection } from "lexical"

export type Passage = {
  text: string
  replace: (value: string) => void
  format?: (style: "bold" | "italic") => void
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
        ],
        onError(error) {
          throw error
        },
        editorState: () => {
          $convertFromMarkdownString(initial, transformers)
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
            const range = selection.clone()
            select({
              text: range.getTextContent(),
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
