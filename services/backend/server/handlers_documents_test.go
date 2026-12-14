package server

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/signintech/gopdf"
)

func postDocument(t *testing.T, handler gin.HandlerFunc, name string, content []byte) *httptest.ResponseRecorder {
	t.Helper()
	router := gin.New()
	router.POST("/", handler)
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("file", name)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(content); err != nil {
		t.Fatal(err)
	}
	if err := form.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/", &body)
	req.Header.Set("Content-Type", form.FormDataContentType())
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, req)
	return recorder
}

func TestExtractDocumentText(t *testing.T) {
	app := &App{}
	long := strings.Repeat("a", 30_000)
	recorder := postDocument(t, app.extractDocumentText, "long.txt", []byte(long))
	var result struct {
		Text  string
		Pages []documentTextPage
	}
	if recorder.Code != http.StatusOK || json.Unmarshal(recorder.Body.Bytes(), &result) != nil || result.Text != long {
		t.Fatalf("a comparison takes longer texts than a redaction, got %d", recorder.Code)
	}
	if recorder := postDocument(t, app.extractDocumentText, "long.txt", []byte(strings.Repeat("a", maxCompareCharacters+1))); recorder.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusRequestEntityTooLarge)
	}

	requireTools(t, "pdftotext", "pdftoppm")
	recorder = postDocument(t, app.extractDocumentText, "document.pdf",
		testPDF(t, "Kontakt: Jörg Meyer", gopdf.PageSizeA4, gopdf.PageSizeA4))
	if recorder.Code != http.StatusOK || json.Unmarshal(recorder.Body.Bytes(), &result) != nil {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}
	if len(result.Pages) != 2 || result.Pages[0].Text != "Kontakt: Jörg Meyer" || result.Text != "Kontakt: Jörg Meyer\n\nKontakt: Jörg Meyer" {
		t.Fatalf("unexpected result %+v", result)
	}
}

func TestSummarizeDocumentChangesValidation(t *testing.T) {
	router := gin.New()
	app := &App{}
	router.POST("/", app.summarizeDocumentChanges)
	change := documentChange{Removed: "30 Tage", Added: "14 Tage"}
	for _, body := range []map[string]any{
		{"endpointId": "", "changes": []documentChange{change}},
		{"endpointId": "model", "changes": []documentChange{}},
		{"endpointId": "model", "changes": []documentChange{{Added: strings.Repeat("x", maxCompareInput+1)}}},
	} {
		payload, _ := json.Marshal(body)
		req := httptest.NewRequest(http.MethodPost, "/", bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, req)
		if recorder.Code != http.StatusBadRequest {
			t.Errorf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
		}
	}

	message, err := compareSummaryMessage("v1.pdf", "v2.pdf", []documentChange{change}, true)
	var decoded struct {
		Shortened bool
		Changes   []struct {
			Number  int
			Removed string
		}
	}
	if err != nil || json.Unmarshal([]byte(message), &decoded) != nil || !decoded.Shortened ||
		len(decoded.Changes) != 1 || decoded.Changes[0].Number != 1 || decoded.Changes[0].Removed != "30 Tage" {
		t.Fatalf("unexpected message %s (%v)", message, err)
	}
}
