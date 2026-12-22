package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestCanvasRejectsIncompleteRevision(t *testing.T) {
	for _, body := range []string{
		`{"selection":"  ","instruction":"shorten"}`,
		`{"selection":"paragraph","instruction":""}`,
		`{"selection":"` + strings.Repeat("x", 129<<10) + `","instruction":"shorten"}`,
	} {
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodPost, "/tools/canvas/revise", strings.NewReader(body))
		new(App).reviseCanvasSelection(c)
		if recorder.Code != http.StatusBadRequest && recorder.Code != http.StatusRequestEntityTooLarge {
			t.Fatalf("unexpected status %d", recorder.Code)
		}
	}
}
