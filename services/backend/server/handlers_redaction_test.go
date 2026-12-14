package server

import (
	"bytes"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"image/png"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/signintech/gopdf"
	"golang.org/x/image/font/gofont/goregular"
)

func TestParseRedactionFindings(t *testing.T) {
	const document = "Kontakt: Jörg Meyer, joerg@example.org"
	findings, err := parseRedactionFindings(document, "```json\n[{\"text\":\"Jörg Meyer\",\"kind\":\"name\"}]\n```")
	if err != nil || len(findings) != 1 || findings[0].Text != "Jörg Meyer" || findings[0].Kind != "name" {
		t.Fatalf("expected the verbatim name, got %v, %v", findings, err)
	}

	for _, invalid := range []string{
		`null`,
		`[{"text":"Jorg Meyer","kind":"name"}]`,
		`[{"text":" ","kind":"name"}]`,
	} {
		if _, err := parseRedactionFindings(document, invalid); err == nil {
			t.Errorf("expected an error for %s", invalid)
		}
	}
}

func TestExtractRedactionText(t *testing.T) {
	router := gin.New()
	app := &App{}
	router.POST("/", app.extractRedactionText)

	for _, test := range []struct {
		name, input string
		want        int
	}{
		{"document.txt", "  Jörg Meyer\r\nAnschrift", http.StatusOK},
		{"document.png", "fake image", http.StatusUnprocessableEntity},
		{"document.exe", "binary", http.StatusUnsupportedMediaType},
		{"invalid.txt", "\xff", http.StatusUnprocessableEntity},
		{"long.md", strings.Repeat("ö", 20001), http.StatusRequestEntityTooLarge},
	} {
		t.Run(test.name, func(t *testing.T) {
			var body bytes.Buffer
			form := multipart.NewWriter(&body)
			part, err := form.CreateFormFile("file", test.name)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := io.WriteString(part, test.input); err != nil {
				t.Fatal(err)
			}
			if err := form.Close(); err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(http.MethodPost, "/", &body)
			req.Header.Set("Content-Type", form.FormDataContentType())
			recorder := httptest.NewRecorder()
			router.ServeHTTP(recorder, req)
			if recorder.Code != test.want {
				t.Fatalf("status = %d, want %d", recorder.Code, test.want)
			}
			if test.want == http.StatusOK {
				var result struct{ Text string }
				if err := json.Unmarshal(recorder.Body.Bytes(), &result); err != nil || result.Text != test.input {
					t.Fatalf("extraction must preserve text offsets, got %q (%v)", result.Text, err)
				}
			}
		})
	}
}

// testPDF writes a page per size with one line of text, using the app's own
// PDF writer.
func testPDF(t *testing.T, line string, sizes ...*gopdf.Rect) []byte {
	t.Helper()
	document := &gopdf.GoPdf{}
	document.Start(gopdf.Config{Unit: gopdf.UnitPT, PageSize: *gopdf.PageSizeA4})
	if err := document.AddTTFFontData("test", goregular.TTF); err != nil {
		t.Fatal(err)
	}
	if err := document.SetFont("test", "", 20); err != nil {
		t.Fatal(err)
	}
	for _, size := range sizes {
		document.AddPageWithOption(gopdf.PageOption{PageSize: size})
		document.SetXY(60, 60)
		if err := document.Cell(nil, line); err != nil {
			t.Fatal(err)
		}
	}
	return document.GetBytesPdf()
}

func requireTools(t *testing.T, tools ...string) {
	t.Helper()
	for _, tool := range tools {
		if _, err := exec.LookPath(tool); err != nil {
			t.Skipf("%s is unavailable", tool)
		}
	}
}

func TestRedactPDF(t *testing.T) {
	requireTools(t, "pdftotext", "pdftoppm")
	original := testPDF(t, "Kontakt: Jörg Meyer, Berlin", gopdf.PageSizeA4, gopdf.PageSizeA4Landscape)
	doc, _ := openDocument("document.pdf", original)

	pages, err := readDocumentPages(t.Context(), doc, redactionLimits, false, true)
	if err != nil || len(pages) != 2 {
		t.Fatalf("expected two pages, got %d (%v)", len(pages), err)
	}
	words := pages[1].Words
	if len(words) != 4 || words[1].Text != "Jörg" || words[2].Text != "Meyer," || pages[1].Width < pages[1].Height || pages[1].OCR {
		t.Fatalf("unexpected page: %v x %v, %v", pages[1].Width, pages[1].Height, words)
	}
	if !strings.HasPrefix(pages[0].Image, "data:image/jpeg;base64,") {
		t.Fatal("expected a preview image")
	}

	bar := redactionBox{X0: words[1].X0 - 1, Y0: words[1].Y0, X1: words[2].X1 + 1, Y1: words[2].Y1}
	result, err := redactDocument(t.Context(), doc, [][]redactionBox{{}, {bar}}, false)
	if err != nil {
		t.Fatal(err)
	}
	exported, err := readPDFWords(t.Context(), result, redactionLimits)
	if err != nil || len(exported) != 2 || len(exported[0].Words)+len(exported[1].Words) != 0 {
		t.Fatalf("the export must not contain text, got %v (%v)", exported, err)
	}
	count, err := renderRedactionPDF(t.Context(), result, 1600, func(index int, page *image.RGBA) error {
		scale := float64(page.Bounds().Dx()) / pages[index].Width
		light := 0
		// Only pixels wholly inside the words: the edges blend with the paper.
		for y := int(math.Ceil(words[1].Y0 * scale)); y < int(words[1].Y1*scale); y++ {
			for x := int(math.Ceil(words[1].X0 * scale)); x < int(words[2].X1*scale); x++ {
				if page.RGBAAt(x, y).G > 60 {
					light++
				}
			}
		}
		if covered := light == 0; covered != (index == 1) {
			t.Errorf("page %d: covered = %v", index+1, covered)
		}
		return nil
	})
	if err != nil || count != 2 {
		t.Fatalf("the export must keep both pages, got %d (%v)", count, err)
	}

	for _, invalid := range [][][]redactionBox{
		{},
		{{}, {}, {}},
		{{{X0: 10, Y0: 10, X1: 5, Y1: 20}}, {}},
		{{{X0: 10, Y0: 10, X1: 5000, Y1: 20}}, {}},
		{{{X0: math.NaN(), Y0: 10, X1: 50, Y1: 20}}, {}},
	} {
		if _, err := redactDocument(t.Context(), doc, invalid, false); !errors.Is(err, errRedactionRange) {
			t.Errorf("expected %v to be refused, got %v", invalid, err)
		}
	}
}

// A scan is a PDF of page images. The redaction export makes exactly that.
func TestRecognizeScannedPDF(t *testing.T) {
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
	doc, _ := openDocument("scan.pdf", scan)
	pages, err := readDocumentPages(t.Context(), doc, redactionLimits, false, false)
	if err != nil || len(pages) != 1 || !pages[0].OCR {
		t.Fatalf("expected one recognized page, got %v (%v)", pages, err)
	}
	recognized := documentText(pages)[0]
	if !strings.Contains(recognized, "Meyer") || !strings.Contains(recognized, "Kontakt") {
		t.Fatalf("unexpected text %q", recognized)
	}
	for _, word := range pages[0].Words {
		if word.Text == "Meyer," && (word.X0 < 60 || word.X1 > 595 || word.Y0 < 40 || word.Y1 > 120) {
			t.Fatalf("the word must stand where it is printed: %+v", word)
		}
	}

	// The same scan as a picture.
	var picture bytes.Buffer
	if _, err := renderRedactionPDF(t.Context(), scan, 2400, func(_ int, page *image.RGBA) error {
		return png.Encode(&picture, page)
	}); err != nil {
		t.Fatal(err)
	}
	photo, err := openDocument("photo.png", picture.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	pages, err = readDocumentPages(t.Context(), photo, redactionLimits, false, true)
	if err != nil || len(pages) != 1 || !strings.Contains(documentText(pages)[0], "Meyer") || pages[0].Image == "" {
		t.Fatalf("expected the picture to be read, got %v", err)
	}
	if _, err := redactDocument(t.Context(), photo, [][]redactionBox{{{X0: 10, Y0: 10, X1: 50, Y1: 20}}}, false); err != nil {
		t.Fatalf("a picture must export as a PDF, got %v", err)
	}
}

func TestParseTesseractTSV(t *testing.T) {
	const output = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n" +
		"4\t1\t1\t1\t1\t0\t100\t200\t300\t40\t-1\t\n" +
		"5\t1\t1\t1\t1\t1\t100\t200\t100\t40\t96.5\tJörg\n" +
		"5\t1\t1\t1\t1\t2\t220\t200\t120\t40\t95\tMeyer\n" +
		"5\t1\t1\t1\t2\t1\t100\t260\t100\t40\t3\t~\n" +
		"5\t1\t1\t1\t2\t2\t220\t260\t20\t40\t45\t=\n" +
		"5\t1\t1\t1\t2\t3\t260\t260\t20\t40\t95\t§\n" +
		"5\t1\t2\t1\t1\t1\t100\t400\t100\t40\t90\tBerlin\n"
	words, err := parseTesseractTSV(strings.NewReader(output), 0.5, 0.25)
	if err != nil || len(words) != 4 || words[2].Text != "§" {
		t.Fatalf("expected three words and a sure symbol, got %v (%v)", words, err)
	}
	words = append(words[:2], words[3])
	if words[0] != (redactionWord{Text: "Jörg", X0: 50, Y0: 50, X1: 100, Y1: 60, Line: 1, Block: 1}) {
		t.Fatalf("unexpected first word %+v", words[0])
	}
	if words[1].Line != 1 || words[2].Block != 2 || words[2].Line != 3 {
		t.Fatalf("lines and paragraphs must be numbered per page: %+v", words)
	}
}

func TestDocumentText(t *testing.T) {
	pages := []redactionPage{{Words: []redactionWord{
		{Text: "Die", Line: 1, Block: 1}, {Text: "Ver-", Line: 1, Block: 1},
		{Text: "waltung", Line: 2, Block: 1}, {Text: "von", Line: 2, Block: 1},
		{Text: "Bund-", Line: 2, Block: 1}, {Text: "und", Line: 3, Block: 1},
		{Text: "Ländern.", Line: 3, Block: 1}, {Text: "§", Line: 4, Block: 2},
		{Text: "2", Line: 4, Block: 2},
	}}}
	if got := documentText(pages)[0]; got != "Die Verwaltung von Bund- und Ländern.\n§ 2" {
		t.Fatalf("unexpected text %q", got)
	}
	pages[0].OCR = true
	if got := documentText(pages)[0]; got != "Die Verwaltung von Bund-\nund Ländern.\n\n§ 2" {
		t.Fatalf("a recognized page must keep its lines, got %q", got)
	}
}

func TestJPEGOrientation(t *testing.T) {
	// An APP1 segment with a big-endian TIFF header and one IFD entry: orientation 6.
	exif := []byte("Exif\x00\x00MM\x00\x2a\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06\x00\x00\x00\x00\x00\x00")
	body := append([]byte{0xFF, 0xD8, 0xFF, 0xE1, 0, byte(len(exif) + 2)}, exif...)
	body = append(body, 0xFF, 0xDA, 0, 2)
	if got := jpegOrientation(body); got != 6 {
		t.Fatalf("orientation = %d, want 6", got)
	}
	if got := jpegOrientation([]byte("not a jpeg")); got != 1 {
		t.Fatalf("orientation = %d, want 1", got)
	}

	picture := image.NewRGBA(image.Rect(0, 0, 3, 2))
	picture.Set(0, 0, color.RGBA{R: 255, A: 255})
	turned := uprightPicture(picture, 6)
	if turned.Bounds().Dx() != 2 || turned.Bounds().Dy() != 3 {
		t.Fatalf("a quarter turn must swap the sides, got %v", turned.Bounds())
	}
	if r, _, _, _ := turned.At(1, 0).RGBA(); r == 0 {
		t.Fatal("the top left corner must turn to the top right")
	}
}
