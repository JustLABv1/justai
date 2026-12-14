package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/signintech/gopdf"
	"golang.org/x/image/font"
	"golang.org/x/image/font/gofont/gomedium"
	"golang.org/x/image/font/gofont/goregular"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
)

var labelFont = sync.OnceValues(func() (*opentype.Font, error) {
	return opentype.Parse(gomedium.TTF)
})

func labelFace(size float64) (font.Face, error) {
	parsed, err := labelFont()
	if err != nil {
		return nil, err
	}
	return opentype.NewFace(parsed, &opentype.FaceOptions{Size: size, DPI: 72, Hinting: font.HintingFull})
}

// drawLabel writes a placeholder into its bar, as large as the bar allows.
// Text that does not fit is cut off at the bar, never drawn over the page.
func drawLabel(page *image.RGBA, area image.Rectangle, label string) {
	if area.Dx() < 6 || area.Dy() < 6 {
		return
	}
	size := float64(area.Dy()) * 0.7
	face, err := labelFace(size)
	if err != nil {
		return
	}
	if width := font.MeasureString(face, label).Ceil(); width > area.Dx()-4 {
		_ = face.Close()
		size = max(size*float64(area.Dx()-4)/float64(width), 6)
		if face, err = labelFace(size); err != nil {
			return
		}
	}
	defer func() { _ = face.Close() }()
	metrics := face.Metrics()
	width := font.MeasureString(face, label).Ceil()
	ascent, descent := metrics.Ascent.Ceil(), metrics.Descent.Ceil()
	drawer := font.Drawer{
		Dst:  page.SubImage(area).(*image.RGBA),
		Src:  image.NewUniform(pseudonymInk),
		Face: face,
		Dot: fixed.P(
			area.Min.X+max((area.Dx()-width)/2, 2),
			area.Min.Y+(area.Dy()-ascent-descent)/2+ascent,
		),
	}
	drawer.DrawString(label)
}

// searchablePDF builds a PDF of page images with the words of every page laid
// under the image: the pages look like the original, and their text can be
// searched, selected and copied. Like the redaction export, it holds nothing
// else of the original file.
func searchablePDF(ctx context.Context, doc *uploadedDocument, pages []redactionPage) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*redactionPDFTimeout)
	defer cancel()
	pdf := &gopdf.GoPdf{}
	pdf.Start(gopdf.Config{Unit: gopdf.UnitPT, PageSize: *gopdf.PageSizeA4})
	if err := pdf.AddTTFFontData("text", goregular.TTF); err != nil {
		return nil, err
	}
	count, err := doc.render(ctx, redactionExportSize, func(index int, rendered *image.RGBA) error {
		if index >= len(pages) {
			return errRedactionRange
		}
		page := &pages[index]
		page.turnToImage(rendered.Bounds())
		size := &gopdf.Rect{W: page.Width, H: page.Height}
		pdf.AddPageWithOption(gopdf.PageOption{PageSize: size})
		for _, word := range page.Words {
			placeWord(pdf, word)
		}
		var encoded bytes.Buffer
		if err := jpeg.Encode(&encoded, rendered, &jpeg.Options{Quality: 88}); err != nil {
			return err
		}
		holder, err := gopdf.ImageHolderByBytes(encoded.Bytes())
		if err != nil {
			return err
		}
		// Drawn after the words, the image covers them.
		return pdf.ImageByHolder(holder, 0, 0, size)
	})
	if err != nil {
		return nil, err
	}
	if count != len(pages) {
		return nil, fmt.Errorf("the PDF could not be rendered completely")
	}
	return pdf.GetBytesPdfReturnErr()
}

// placeWord writes a word in the size that spans its box, so a selection in a
// viewer covers the word in the image.
func placeWord(pdf *gopdf.GoPdf, word redactionWord) {
	height := word.Y1 - word.Y0
	if height <= 0 || word.X1 <= word.X0 {
		return
	}
	size := height
	if err := pdf.SetFont("text", "", size); err != nil {
		return
	}
	width, err := pdf.MeasureTextWidth(word.Text)
	if err != nil || width <= 0 {
		return
	}
	size = min(size*(word.X1-word.X0)/width, height*1.4)
	if size < 1 || pdf.SetFontSize(size) != nil {
		return
	}
	pdf.SetXY(word.X0, word.Y1-height*0.2)
	// A character the font lacks only leaves that word out.
	_ = pdf.Text(word.Text)
}

// exportSearchablePDF returns a scan or photo as a PDF whose text can be
// searched. Pages without a text layer are recognized; ?ocr=1 recognizes
// every page. Neither the file nor the result is stored.
func (a *App) exportSearchablePDF(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	name, body, ok := readToolUpload(c)
	if !ok {
		return
	}
	if !isPagedFile(strings.ToLower(filepath.Ext(name))) {
		writeError(c, http.StatusUnsupportedMediaType, fmt.Errorf("use a PDF or an image"))
		return
	}
	doc, err := openDocument(name, body)
	var pages []redactionPage
	if err == nil {
		pages, err = readDocumentPages(c.Request.Context(), doc, documentLimits{
			characters: maxCompareCharacters, pages: maxRedactionPages,
			tooLong: errCompareTooLong, tooMany: errRedactionPages,
		}, c.Query("ocr") == "1", false)
	}
	if err == nil {
		body, err = searchablePDF(c.Request.Context(), doc, pages)
	}
	if err != nil {
		writeRedactionPDFError(c, err)
		return
	}
	c.Data(http.StatusOK, "application/pdf", body)
}

// exportRewrittenDOCX returns a Word document in which the given passages are
// redacted or replaced by placeholders, with its formatting kept. Neither the
// file nor the result is stored.
func (a *App) exportRewrittenDOCX(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxRedactionFile+(1<<20))
	form, err := c.Request.MultipartReader()
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a document upload is required"))
		return
	}
	var replacements []textReplacement
	var body []byte
	var name string
	for {
		part, err := form.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err == nil {
			switch part.FormName() {
			case "replacements":
				err = json.NewDecoder(io.LimitReader(part, 1<<20)).Decode(&replacements)
			case "file":
				name = part.FileName()
				body, err = io.ReadAll(io.LimitReader(part, maxRedactionFile+1))
				if err == nil && len(body) > maxRedactionFile {
					err = fmt.Errorf("the file exceeds 10 MiB")
				}
			}
		}
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("the upload could not be read"))
			return
		}
	}
	if body == nil || strings.ToLower(filepath.Ext(name)) != ".docx" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a DOCX upload is required"))
		return
	}
	result, unmatched, err := rewriteDOCX(body, replacements)
	switch {
	case errors.Is(err, errRedactionRange):
		writeError(c, http.StatusBadRequest, err)
		return
	case err != nil:
		writeError(c, http.StatusUnprocessableEntity, errDOCXInvalid)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"document":  base64.StdEncoding.EncodeToString(result),
		"unmatched": unmatched,
	})
}
