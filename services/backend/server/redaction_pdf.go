package server

import (
	"bufio"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"os/exec"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/signintech/gopdf"
)

const (
	maxRedactionCharacters = 20000
	maxRedactionPages      = 40
	redactionPDFTimeout    = 25 * time.Second
	// The long side of a page image in pixels. 2339 is A4 at 200 dpi.
	redactionPreviewSize = 1600
	redactionExportSize  = 2339
	// Points added left and right of a redacted word, so no edge of a letter
	// stays visible. The height already spans the full line of the font.
	redactionPadding = 1
)

// redactionWord is one word of a PDF page. Coordinates are in points from the
// top left corner. Line numbers the lines of a page, Block its paragraphs.
type redactionWord struct {
	Text  string  `json:"text"`
	X0    float64 `json:"x0"`
	Y0    float64 `json:"y0"`
	X1    float64 `json:"x1"`
	Y1    float64 `json:"y1"`
	Line  int     `json:"line"`
	Block int     `json:"block"`
}

type redactionPage struct {
	Width  float64         `json:"width"`
	Height float64         `json:"height"`
	Image  string          `json:"image"`
	Words  []redactionWord `json:"words"`
}

var (
	errRedactionNoText  = errors.New("the file contains no readable text")
	errRedactionTooLong = errors.New("the extracted text exceeds 20,000 characters")
	errRedactionPages   = errors.New("the PDF has more than 40 pages")
	errRedactionRange   = errors.New("the redactions do not match the document")
)

// readRedactionPDF reads the words of a PDF and where they stand on the page.
// The same file always gives the same words in the same order, which lets an
// export name the words to redact by their index.
func readRedactionPDF(ctx context.Context, body []byte) ([]redactionPage, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	command := exec.CommandContext(ctx, "pdftotext", "-bbox-layout", "-enc", "UTF-8", "-", "-")
	command.Stdin = bytes.NewReader(body)
	stdout, err := command.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := command.Start(); err != nil {
		return nil, fmt.Errorf("pdftotext is unavailable: %w", err)
	}
	const limit = 16 << 20
	output, readErr := io.ReadAll(io.LimitReader(stdout, limit+1))
	if len(output) > limit {
		cancel()
		_ = command.Wait()
		return nil, errRedactionTooLong
	}
	if err := errors.Join(readErr, command.Wait()); err != nil {
		return nil, err
	}

	// Document metadata and broken fonts can put characters in the output that
	// XML does not allow.
	clean := strings.Map(func(r rune) rune {
		if r < 0x20 && r != '\n' && r != '\t' {
			return -1
		}
		return r
	}, strings.ToValidUTF8(string(output), ""))
	decoder := xml.NewDecoder(strings.NewReader(clean))
	decoder.Strict = false

	var pages []redactionPage
	characters, line, block := 0, 0, 0
	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		element, ok := token.(xml.StartElement)
		if !ok {
			continue
		}
		switch element.Name.Local {
		case "page":
			page := redactionPage{Words: []redactionWord{}}
			for _, attribute := range element.Attr {
				switch attribute.Name.Local {
				case "width":
					_, _ = fmt.Sscan(attribute.Value, &page.Width)
				case "height":
					_, _ = fmt.Sscan(attribute.Value, &page.Height)
				}
			}
			if page.Width <= 0 || page.Height <= 0 {
				return nil, fmt.Errorf("a PDF page has no size")
			}
			if len(pages) == maxRedactionPages {
				return nil, errRedactionPages
			}
			pages = append(pages, page)
			line, block = 0, 0
		case "block":
			block++
		case "line":
			line++
		case "word":
			var word struct {
				XMin float64 `xml:"xMin,attr"`
				YMin float64 `xml:"yMin,attr"`
				XMax float64 `xml:"xMax,attr"`
				YMax float64 `xml:"yMax,attr"`
				Text string  `xml:",chardata"`
			}
			if err := decoder.DecodeElement(&word, &element); err != nil {
				return nil, err
			}
			if len(pages) == 0 || strings.TrimSpace(word.Text) == "" {
				continue
			}
			characters += utf8.RuneCountInString(word.Text) + 1
			if characters > maxRedactionCharacters {
				return nil, errRedactionTooLong
			}
			page := &pages[len(pages)-1]
			page.Words = append(page.Words, redactionWord{
				Text: word.Text, Line: line, Block: block,
				X0: min(word.XMin, word.XMax), Y0: min(word.YMin, word.YMax),
				X1: max(word.XMin, word.XMax), Y1: max(word.YMin, word.YMax),
			})
		}
	}
	if characters == 0 {
		return nil, errRedactionNoText
	}
	return pages, nil
}

// renderRedactionPDF draws every page and passes the images on one by one, so
// only a single uncompressed page is in memory. Nothing is written to disk.
func renderRedactionPDF(ctx context.Context, body []byte, size int, each func(index int, page *image.RGBA) error) (int, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	command := exec.CommandContext(ctx, "pdftoppm", "-scale-to", fmt.Sprint(size))
	command.Stdin = bytes.NewReader(body)
	stdout, err := command.StdoutPipe()
	if err != nil {
		return 0, err
	}
	if err := command.Start(); err != nil {
		return 0, fmt.Errorf("pdftoppm is unavailable: %w", err)
	}
	reader := bufio.NewReaderSize(stdout, 1<<20)
	count := 0
	for {
		if _, err = reader.Peek(1); errors.Is(err, io.EOF) {
			return count, command.Wait()
		}
		var page *image.RGBA
		if err == nil {
			page, err = readPPM(reader, size+1)
		}
		if err == nil {
			err = each(count, page)
		}
		if err != nil {
			cancel()
			_ = command.Wait()
			return count, err
		}
		count++
	}
}

func readPPM(reader *bufio.Reader, maxSide int) (*image.RGBA, error) {
	var magic string
	var width, height, depth int
	if _, err := fmt.Fscanf(reader, "%s\n%d %d\n%d\n", &magic, &width, &height, &depth); err != nil {
		return nil, err
	}
	if magic != "P6" || depth != 255 || width < 1 || height < 1 || width > maxSide || height > maxSide {
		return nil, fmt.Errorf("unexpected page image")
	}
	page := image.NewRGBA(image.Rect(0, 0, width, height))
	row := make([]byte, width*3)
	for y := range height {
		if _, err := io.ReadFull(reader, row); err != nil {
			return nil, err
		}
		target := page.Pix[y*page.Stride:]
		for x := range width {
			target[x*4], target[x*4+1], target[x*4+2], target[x*4+3] = row[x*3], row[x*3+1], row[x*3+2], 255
		}
	}
	return page, nil
}

// turnToImage swaps the size of a rotated page: pdftotext reports the size
// before the rotation, but the word positions after it.
func (p *redactionPage) turnToImage(bounds image.Rectangle) {
	if (p.Width > p.Height) != (bounds.Dx() > bounds.Dy()) {
		p.Width, p.Height = p.Height, p.Width
	}
}

func redactionPreview(ctx context.Context, body []byte) ([]redactionPage, error) {
	ctx, cancel := context.WithTimeout(ctx, redactionPDFTimeout)
	defer cancel()
	pages, err := readRedactionPDF(ctx, body)
	if err != nil {
		return nil, err
	}
	count, err := renderRedactionPDF(ctx, body, redactionPreviewSize, func(index int, page *image.RGBA) error {
		if index >= len(pages) {
			return errRedactionRange
		}
		var encoded bytes.Buffer
		if err := jpeg.Encode(&encoded, page, &jpeg.Options{Quality: 85}); err != nil {
			return err
		}
		pages[index].turnToImage(page.Bounds())
		pages[index].Image = "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(encoded.Bytes())
		return nil
	})
	if err == nil && count != len(pages) {
		err = fmt.Errorf("the PDF could not be rendered completely")
	}
	return pages, err
}

// redactPDF builds a new PDF from page images in which the chosen words are
// painted over. The result holds no text, metadata, attachments or other parts
// of the original file, so a redacted word cannot be recovered from it.
func redactPDF(ctx context.Context, body []byte, redactions [][]int) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, redactionPDFTimeout)
	defer cancel()
	pages, err := readRedactionPDF(ctx, body)
	if err != nil {
		return nil, err
	}
	if len(redactions) != len(pages) {
		return nil, errRedactionRange
	}
	for index, words := range redactions {
		for _, word := range words {
			if word < 0 || word >= len(pages[index].Words) {
				return nil, errRedactionRange
			}
		}
	}

	pdf := &gopdf.GoPdf{}
	pdf.Start(gopdf.Config{Unit: gopdf.UnitPT, PageSize: *gopdf.PageSizeA4})
	count, err := renderRedactionPDF(ctx, body, redactionExportSize, func(index int, rendered *image.RGBA) error {
		if index >= len(pages) {
			return errRedactionRange
		}
		page := &pages[index]
		page.turnToImage(rendered.Bounds())
		for _, box := range redactionBoxes(page.Words, redactions[index]) {
			scaleX := float64(rendered.Bounds().Dx()) / page.Width
			scaleY := float64(rendered.Bounds().Dy()) / page.Height
			draw.Draw(rendered, image.Rect(
				int(math.Floor(box.X0*scaleX)), int(math.Floor(box.Y0*scaleY)),
				int(math.Ceil(box.X1*scaleX)), int(math.Ceil(box.Y1*scaleY)),
			), image.NewUniform(color.Black), image.Point{}, draw.Src)
		}
		var encoded bytes.Buffer
		if err := jpeg.Encode(&encoded, rendered, &jpeg.Options{Quality: 88}); err != nil {
			return err
		}
		holder, err := gopdf.ImageHolderByBytes(encoded.Bytes())
		if err != nil {
			return err
		}
		size := &gopdf.Rect{W: page.Width, H: page.Height}
		pdf.AddPageWithOption(gopdf.PageOption{PageSize: size})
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

// redactionBoxes joins neighbouring words of a line into one bar, so the gaps
// do not give away how long each word was.
func redactionBoxes(words []redactionWord, indexes []int) []redactionWord {
	chosen := make(map[int]bool, len(indexes))
	for _, index := range indexes {
		chosen[index] = true
	}
	var boxes []redactionWord
	for index, word := range words {
		if !chosen[index] {
			continue
		}
		box := redactionWord{
			X0: word.X0 - redactionPadding, Y0: word.Y0,
			X1: word.X1 + redactionPadding, Y1: word.Y1, Line: word.Line,
		}
		if chosen[index-1] && words[index-1].Line == word.Line {
			last := &boxes[len(boxes)-1]
			last.X0, last.Y0 = min(last.X0, box.X0), min(last.Y0, box.Y0)
			last.X1, last.Y1 = max(last.X1, box.X1), max(last.Y1, box.Y1)
			continue
		}
		boxes = append(boxes, box)
	}
	return boxes
}

func writeRedactionPDFError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, errRedactionTooLong), errors.Is(err, errRedactionPages):
		writeError(c, http.StatusRequestEntityTooLarge, err)
	case errors.Is(err, errRedactionNoText):
		writeError(c, http.StatusUnprocessableEntity, err)
	case errors.Is(err, errRedactionRange):
		writeError(c, http.StatusBadRequest, err)
	default:
		writeError(c, http.StatusUnprocessableEntity, fmt.Errorf("the PDF could not be read"))
	}
}

// exportRedactedPDF takes the original file and, for each page, the indexes of
// the words to redact. Neither the file nor the result is stored.
func (a *App) exportRedactedPDF(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxRedactionFile+(256<<10))
	form, err := c.Request.MultipartReader()
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a document upload is required"))
		return
	}
	var redactions [][]int
	var body []byte
	for {
		part, err := form.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err == nil {
			err = readRedactionExportPart(part, &redactions, &body)
		}
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("the upload could not be read"))
			return
		}
	}
	if body == nil || redactions == nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a document upload is required"))
		return
	}
	result, err := redactPDF(c.Request.Context(), body, redactions)
	if err != nil {
		writeRedactionPDFError(c, err)
		return
	}
	c.Data(http.StatusOK, "application/pdf", result)
}

func readRedactionExportPart(part *multipart.Part, redactions *[][]int, body *[]byte) (err error) {
	switch part.FormName() {
	case "redactions":
		return json.NewDecoder(part).Decode(redactions)
	case "file":
		*body, err = io.ReadAll(part)
		return err
	}
	return nil
}
