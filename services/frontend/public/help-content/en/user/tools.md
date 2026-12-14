# Tools

**Tools** in the left bar holds helpers for documents. None of them stores your
files: they are read for the task at hand and then discarded.

All tools read PDFs, scans and photos (PNG, JPG, WebP, TIFF) as well as DOCX,
TXT, Markdown and CSV up to 10 MiB.

## Text recognition (OCR) {#ocr}

When a PDF page holds no text, for example because it was scanned, or when you
upload a photo, JustAI recognizes the text in the page image. This happens
automatically in every tool, on the JustAI server and not at an AI provider.
German and English text is recognized.

- Recognition takes up to a minute, depending on the number of pages. Up to 40
  scanned pages per document are recognized.
- Pages with recognized text are marked **OCR**.
- Handwriting, tables and poor scans can be misread. Check the result before
  you rely on it.
- If the text layer of a PDF is broken, for example full of garbled
  characters, choose **Recognize text** in the redaction tool. JustAI then reads
  the page images instead of the text layer.

The **Text recognition** tool shows the recognized text. You can copy it,
download it as TXT or save a **searchable PDF**: it looks like the original,
and its text can be searched, selected and copied.

## Redaction {#redaction}

1. Open **Tools → Redaction** and upload a document.
2. Choose a model and click **Find personal data**. The text is sent to the
   model section by section, and the findings appear on the right.
3. Untick findings or add your own: select a passage in the document, or search
   for a word and redact all matches.
4. Check the **Preview** and download the result.

The result has the format of the original:

- **PDF, scan or photo:** a PDF made of page images. The redacted passages are
  painted over, and the file holds no text or metadata of the original.
- **DOCX:** a Word document with its formatting. The passages are replaced by
  `████`, also in headers and footers, footnotes and links. Comments, tracked
  changes and document properties such as the author are removed. Pictures in
  the document are not checked. If a passage is not found in the file, for
  example because a field splits it, JustAI tells you. Wording that occurs
  more than once is replaced everywhere.
- **TXT, Markdown, CSV:** the same text file with `████` in place of the
  passages.

## Pseudonymization {#pseudonymize}

Pseudonymization replaces personal data with placeholders such as `[PERSON_1]`
or `[ADDRESS_2]` instead of blacking it out. The same name gets the same
placeholder everywhere. The text stays readable, so you can, for example, give
it to an external AI model without revealing the names.

1. Open **Tools → Pseudonymization**, or switch to **Pseudonymize** at the top
   right of the redaction tool.
2. Find and choose the passages as for a redaction.
3. Download the result in the **Preview**. It has the format of the original,
   as with a redaction. In a PDF the placeholders stand where the passages
   were. You can also copy just the text or download it as TXT.
4. Download the **key** and keep it apart from the text. It turns the
   placeholders back into names.

### Restoring names {#restore}

Paste an answer you got about the pseudonymized text under **Restore names in a
text**. JustAI puts the names back, even where the model wrote a placeholder
slightly differently, such as `[Person 1]`. For an earlier pseudonymization,
load its key file first.

Restoring runs in your browser only. Neither the key nor the text is sent to
JustAI or a model.

## Comparing documents {#compare}

1. Open **Tools → Document comparison**.
2. Upload the original and the revised version. They may be in different
   formats, such as a DOCX and a scan.
3. JustAI shows the text with every change: removed text is struck through in
   red, added text is green. Unchanged stretches are folded; **Full text**
   shows everything.
4. Step through the changes with the arrows or the list on the right.

Line breaks, spacing and hyphenation at the end of a line do not count as
changes. The comparison itself runs in your browser.

**Summarize changes** has a model describe what changed in substance, such as
deadlines, amounts or responsibilities. It receives only the changes and a few
words around each. Numbers in square brackets refer to the changes in the list.

**Download report** saves the summary and every change as a Markdown file.
