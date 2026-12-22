type Item<Message> = { parentId?: string | null; message?: Message }

export type ConversationBranches<Message> = {
  headId: string
  messages: Array<{ parentId: string | null; message: Message }>
}

/**
 * The stored message tree, when there is more to it than the shown messages:
 * answers that were regenerated and questions that were edited have versions.
 * `active` is the path of messages shown first, from the oldest to the newest.
 */
export function conversationBranches<Message extends { id: string }>(
  items: ReadonlyArray<Item<Message>>,
  active: readonly Message[]
): ConversationBranches<Message> | undefined {
  const head = active.at(-1)
  if (!head) return undefined
  const activeIds = new Set(active.map((message) => message.id))
  const ids = new Set(items.map((item) => item.message?.id))
  const messages: ConversationBranches<Message>["messages"] = []
  for (const { parentId, message } of items) {
    if (!message) continue
    if (!parentId || ids.has(parentId)) {
      messages.push({ parentId: parentId || null, message })
    } else if (activeIds.has(message.id)) {
      // Long chats are listed from their newest messages on, so the parent of
      // the first one can be missing.
      messages.push({ parentId: null, message })
    }
  }
  const parents = new Set(messages.map((item) => item.parentId))
  // Every message has a parent of its own as long as nothing branches.
  if (parents.size === messages.length) return undefined
  return { headId: head.id, messages }
}
