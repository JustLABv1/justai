package server

import (
	"bytes"
	"encoding/json"
	"errors"
	"image"
	"io"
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
		{"document.png", "fake image", http.StatusUnsupportedMediaType},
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

// The document under test comes from the app's own PDF writer.
func TestRedactPDF(t *testing.T) {
	for _, tool := range []string{"pdftotext", "pdftoppm"} {
		if _, err := exec.LookPath(tool); err != nil {
			t.Skipf("%s is unavailable", tool)
		}
	}
	document := &gopdf.GoPdf{}
	document.Start(gopdf.Config{Unit: gopdf.UnitPT, PageSize: *gopdf.PageSizeA4})
	if err := document.AddTTFFontData("test", goregular.TTF); err != nil {
		t.Fatal(err)
	}
	if err := document.SetFont("test", "", 14); err != nil {
		t.Fatal(err)
	}
	for _, size := range []*gopdf.Rect{gopdf.PageSizeA4, gopdf.PageSizeA4Landscape} {
		document.AddPageWithOption(gopdf.PageOption{PageSize: size})
		document.SetXY(60, 60)
		if err := document.Cell(nil, "Kontakt: Jörg Meyer, Berlin"); err != nil {
			t.Fatal(err)
		}
	}
	original := document.GetBytesPdf()

	pages, err := redactionPreview(t.Context(), original)
	if err != nil || len(pages) != 2 {
		t.Fatalf("expected two pages, got %d (%v)", len(pages), err)
	}
	words := pages[1].Words
	if len(words) != 4 || words[1].Text != "Jörg" || words[2].Text != "Meyer," || pages[1].Width < pages[1].Height {
		t.Fatalf("unexpected page: %v x %v, %v", pages[1].Width, pages[1].Height, words)
	}

	result, err := redactPDF(t.Context(), original, [][]int{{}, {1, 2}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := readRedactionPDF(t.Context(), result); !errors.Is(err, errRedactionNoText) {
		t.Fatalf("the export must not contain text, got %v", err)
	}
	count, err := renderRedactionPDF(t.Context(), result, 1600, func(index int, page *image.RGBA) error {
		scale := float64(page.Bounds().Dx()) / pages[index].Width
		light := 0
		for y := int(words[1].Y0 * scale); y < int(words[1].Y1*scale); y++ {
			for x := int(words[1].X0 * scale); x < int(words[2].X1*scale); x++ {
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

	for _, invalid := range [][][]int{{}, {{}, {4}}, {{-1}, {}}} {
		if _, err := redactPDF(t.Context(), original, invalid); !errors.Is(err, errRedactionRange) {
			t.Errorf("expected %v to be refused, got %v", invalid, err)
		}
	}
}
