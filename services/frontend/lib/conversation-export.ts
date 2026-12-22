/** A file name every operating system accepts, taken from the chat title. */
export function exportFilename(title: string, format: "md" | "pdf") {
  // A chat without a title yet carries this name.
  const name = (title === "New conversation" ? "" : title)
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, "")
  return `${name || "Chat"}.${format}`
}
