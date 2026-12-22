export function conversationCacheKey(scope: string, conversationId: string) {
  // JSON encoding keeps the tenant/user scope and conversation id unambiguous
  // even if either value contains the separator used by a human-readable key.
  return JSON.stringify([scope, conversationId])
}

type KeyStore = Pick<Storage, "length" | "key" | "removeItem">

/** Removes everything the browser stored about one conversation. */
export function purgeConversationStorage(
  conversationId: string,
  stores: KeyStore[]
) {
  for (const store of stores) {
    for (let index = store.length - 1; index >= 0; index -= 1) {
      const key = store.key(index)
      if (key?.includes(conversationId)) store.removeItem(key)
    }
  }
}
