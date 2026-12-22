import { toast } from "@/components/ui/toast"
import { exportFilename } from "@/lib/conversation-export"
import { downloadFile } from "@/lib/download-file"

/** Downloads a whole chat; a failure is shown as a notification. */
export async function exportConversation(
  id: string,
  title: string,
  format: "md" | "pdf",
  locale: string,
  t: (message: string) => string
) {
  try {
    await downloadFile(
      `/api/v1/conversations/${id}/export?format=${format}&lang=${locale}`,
      exportFilename(title, format)
    )
  } catch {
    toast.add({
      title: t(
        format === "pdf"
          ? "The chat could not be exported as a PDF. Try Markdown instead."
          : "The chat could not be exported."
      ),
      type: "destructive",
      timeout: 10000,
      priority: "high",
    })
  }
}
