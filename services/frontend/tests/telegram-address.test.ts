import assert from "node:assert/strict"
import test from "node:test"

import { telegramAddress } from "../lib/telegram.ts"

test("builds a Telegram bot address with the chat as a query parameter", () => {
  assert.equal(
    telegramAddress(" 123:abc ", " @meinkanal "),
    "https://api.telegram.org/bot123:abc/sendMessage?chat_id=%40meinkanal"
  )
  assert.equal(
    telegramAddress("123:abc", "-1001234"),
    "https://api.telegram.org/bot123:abc/sendMessage?chat_id=-1001234"
  )
})
