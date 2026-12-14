package server

import (
	"archive/zip"
	"bytes"
	"image"
	"io"
	"strings"
	"testing"

	"github.com/signintech/gopdf"
)

func testDOCX(t *testing.T, parts map[string]string) []byte {
	t.Helper()
	var body bytes.Buffer
	writer := zip.NewWriter(&body)
	for name, content := range parts {
		part, err := writer.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(part, content); err != nil {
			t.Fatal(err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	return body.Bytes()
}

func readDOCX(t *testing.T, body []byte) map[string]string {
	t.Helper()
	reader, err := zip.NewReader(bytes.NewReader(body), int64(len(body)))
	if err != nil {
		t.Fatal(err)
	}
	parts := map[string]string{}
	for _, file := range reader.File {
		source, err := file.Open()
		if err != nil {
			t.Fatal(err)
		}
		content, _ := io.ReadAll(source)
		_ = source.Close()
		parts[file.Name] = string(content)
	}
	return parts
}

func TestRewriteDOCX(t *testing.T) {
	const document = `<w:document><w:body>` +
		// A name split over runs with different formatting.
		`<w:p><w:r><w:t>Sehr geehrter Herr Jö</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>rg</w:t></w:r><w:r><w:t xml:space="preserve"> Meyer,</w:t></w:r></w:p>` +
		// A tracked deletion keeps the old text; a comment names its author.
		`<w:p><w:commentRangeStart w:id="0"/><w:r><w:t>Meyer &amp; Söhne</w:t></w:r><w:del w:id="1" w:author="Anna Roth"><w:r><w:delText>Jörg Meyer</w:delText></w:r></w:del><w:ins w:id="2" w:author="Anna Roth"><w:r><w:t> GmbH</w:t></w:r></w:ins><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r></w:p>` +
		`<w:p><w:r><w:instrText> HYPERLINK "mailto:joerg@example.org" </w:instrText></w:r><w:r><w:t>joerg@example.org</w:t></w:r></w:p>` +
		`</w:body></w:document>`
	original := testDOCX(t, map[string]string{
		"[Content_Types].xml":          `<Types><Override PartName="/word/document.xml" ContentType="x"/><Override PartName="/word/comments.xml" ContentType="y"/></Types>`,
		"word/document.xml":            document,
		"word/comments.xml":            `<w:comments><w:comment w:author="Anna Roth"><w:p><w:r><w:t>Jörg anrufen</w:t></w:r></w:p></w:comment></w:comments>`,
		"word/_rels/document.xml.rels": `<Relationships><Relationship Id="r1" Target="comments.xml"/><Relationship Id="r2" Target="mailto:joerg@example.org" TargetMode="External"/></Relationships>`,
		"docProps/core.xml":            `<cp:coreProperties><dc:creator>Anna Roth</dc:creator></cp:coreProperties>`,
		"docProps/app.xml":             `<Properties><Company>Roth KG</Company><Pages>1</Pages></Properties>`,
		"word/header1.xml":             `<w:hdr><w:p><w:r><w:t>Akte Meyer</w:t></w:r></w:p></w:hdr>`,
	})

	result, unmatched, err := rewriteDOCX(original, []textReplacement{
		{Text: "Meyer", Replacement: "[PERSON_2]"},
		{Text: "Jörg Meyer", Replacement: "[PERSON_1]"},
		{Text: "joerg@example.org", Replacement: "[KONTAKT_1]"},
		{Text: "Unbekannt", Replacement: "[PERSON_3]"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if unmatched != 1 {
		t.Fatalf("unmatched = %d, want 1", unmatched)
	}
	parts := readDOCX(t, result)
	body := parts["word/document.xml"]
	for _, leaked := range []string{"Jö", "Meyer", "joerg@", "Anna Roth", "delText", "commentReference"} {
		if strings.Contains(body, leaked) {
			t.Errorf("document still contains %q: %s", leaked, body)
		}
	}
	for _, kept := range []string{
		`<w:t xml:space="preserve">Sehr geehrter Herr [PERSON_1]</w:t>`,
		`<w:rPr><w:b/></w:rPr><w:t xml:space="preserve"></w:t>`,
		`<w:t xml:space="preserve">,</w:t>`,
		`[PERSON_2] &amp; Söhne`,
		`<w:t> GmbH</w:t>`,
		`HYPERLINK "mailto:[KONTAKT_1]"`,
	} {
		if !strings.Contains(body, kept) {
			t.Errorf("document lacks %q: %s", kept, body)
		}
	}
	if _, ok := parts["word/comments.xml"]; ok {
		t.Error("comments must be removed")
	}
	if strings.Contains(parts["[Content_Types].xml"], "comments") || strings.Contains(parts["word/_rels/document.xml.rels"], "comments") {
		t.Error("the package must not point to the removed comments")
	}
	if !strings.Contains(parts["word/_rels/document.xml.rels"], "mailto:[KONTAKT_1]") {
		t.Errorf("links must be rewritten: %s", parts["word/_rels/document.xml.rels"])
	}
	if strings.Contains(parts["docProps/core.xml"], "Anna") || strings.Contains(parts["docProps/app.xml"], "Roth") || !strings.Contains(parts["docProps/app.xml"], "<Pages>1</Pages>") {
		t.Errorf("document properties must lose personal entries: %v", parts)
	}
	if parts["word/header1.xml"] != `<w:hdr><w:p><w:r><w:t xml:space="preserve">Akte [PERSON_2]</w:t></w:r></w:p></w:hdr>` {
		t.Errorf("headers must be rewritten: %s", parts["word/header1.xml"])
	}

	for _, invalid := range [][]textReplacement{nil, {{Text: " ", Replacement: "x"}}} {
		if _, _, err := rewriteDOCX(original, invalid); err == nil {
			t.Errorf("expected %v to be refused", invalid)
		}
	}
	if _, _, err := rewriteDOCX([]byte("not a zip"), []textReplacement{{Text: "a", Replacement: "b"}}); err == nil {
		t.Error("expected a broken file to be refused")
	}
}

func TestPseudonymizedPDF(t *testing.T) {
	requireTools(t, "pdftotext", "pdftoppm")
	original := testPDF(t, "Kontakt: Jörg Meyer, Berlin", gopdf.PageSizeA4)
	doc, _ := openDocument("document.pdf", original)
	pages, err := readDocumentPages(t.Context(), doc, redactionLimits, false, false)
	if err != nil {
		t.Fatal(err)
	}
	words := pages[0].Words
	bar := redactionBox{X0: words[1].X0 - 1, Y0: words[1].Y0, X1: words[2].X1 + 1, Y1: words[2].Y1, Label: "[PERSON_1]"}
	result, err := redactDocument(t.Context(), doc, [][]redactionBox{{bar}}, true)
	if err != nil {
		t.Fatal(err)
	}
	_, err = renderRedactionPDF(t.Context(), result, 1600, func(_ int, page *image.RGBA) error {
		scale := float64(page.Bounds().Dx()) / pages[0].Width
		fill, ink, black := 0, 0, 0
		for y := int(bar.Y0*scale) + 2; y < int(bar.Y1*scale)-1; y++ {
			for x := int(bar.X0*scale) + 2; x < int(bar.X1*scale)-1; x++ {
				pixel := page.RGBAAt(x, y)
				switch {
				case pixel.R > 200 && pixel.B > 230:
					fill++
				case pixel.B > pixel.R+60:
					ink++
				case pixel.R < 60 && pixel.G < 60 && pixel.B < 60:
					black++
				}
			}
		}
		if fill == 0 || ink == 0 || black > 0 {
			t.Errorf("the bar must be light with a blue placeholder and no original text: fill %d, ink %d, black %d", fill, ink, black)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := redactDocument(t.Context(), doc, [][]redactionBox{{{X0: 1, Y0: 1, X1: 9, Y1: 9, Label: "<script>"}}}, true); err == nil {
		t.Error("a label must be a placeholder")
	}
}

func TestSearchablePDF(t *testing.T) {
	requireTools(t, "pdftotext", "pdftoppm", "tesseract")
	if ocrLanguages() == "" {
		t.Skip("no OCR languages are installed")
	}
	text := testPDF(t, "Kontakt: Jörg Meyer, Musterstraße 12", gopdf.PageSizeA4)
	textDoc, _ := openDocument("document.pdf", text)
	scan, err := redactDocument(t.Context(), textDoc, [][]redactionBox{{}}, false)
	if err != nil {
		t.Fatal(err)
	}
	recorder := postDocument(t, (&App{}).exportSearchablePDF, "scan.pdf", scan)
	if recorder.Code != 200 {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	pages, err := readPDFWords(t.Context(), recorder.Body.Bytes(), redactionLimits)
	if err != nil || len(pages) != 1 {
		t.Fatalf("expected one page, got %v", err)
	}
	found := documentText(pages)[0]
	if !strings.Contains(found, "Meyer") {
		t.Fatalf("the PDF must be searchable, got %q", found)
	}
	for _, word := range pages[0].Words {
		if strings.HasPrefix(word.Text, "Meyer") && (word.X0 < 100 || word.X0 > 400 || word.Y0 < 40 || word.Y1 > 120) {
			t.Fatalf("the text must lie under its picture: %+v", word)
		}
	}
}
