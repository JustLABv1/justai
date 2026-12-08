/** A Telegram bot's sendMessage address with the chat it writes to. */
export function telegramAddress(token: string, chat: string) {
  return `https://api.telegram.org/bot${token.trim()}/sendMessage?chat_id=${encodeURIComponent(chat.trim())}`
}
