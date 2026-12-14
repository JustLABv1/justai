package server

import (
	"bufio"
	"bytes"
	"context"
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
	"path/filepath"
	"regexp"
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
	// OCR marks a page whose words come from text recognition.
	OCR bool `json:"ocr,omitempty"`
}

var (
	errRedactionNoText  = errors.New("the file contains no readable text")
	errRedactionTooLong = errors.New("the extracted text exceeds 20,000 characters")
	errRedactionPages   = errors.New("the PDF has more than 40 pages")
	errRedactionRange   = errors.New("the redactions do not match the document")
)

// readPDFWords reads the words of a PDF's text layer and where they stand on
// the page. A page without a text layer, such as a scan, has no words.
func readPDFWords(ctx context.Context, body []byte, limits documentLimits) ([]redactionPage, error) {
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
		return nil, limits.tooLong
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
			if len(pages) == limits.pages {
				return nil, limits.tooMany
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
			if characters > limits.characters {
				return nil, limits.tooLong
			}
			page := &pages[len(pages)-1]
			page.Words = append(page.Words, redactionWord{
				Text: word.Text, Line: line, Block: block,
				X0: min(word.XMin, word.XMax), Y0: min(word.YMin, word.YMax),
				X1: max(word.XMin, word.XMax), Y1: max(word.YMin, word.YMax),
			})
		}
	}
	if len(pages) == 0 {
		return nil, fmt.Errorf("the PDF has no pages")
	}
	return pages, nil
}

// renderRedactionPDF draws every page and passes the images on one by one, so
// only a single uncompressed page is in memory. Nothing is written to disk.
func renderRedactionPDF(ctx context.Context, body []byte, size int, each func(index int, page *image.RGBA) error) (int, error) {
	return renderPDFPages(ctx, body, size, 0, each)
}

// renderPDFPages draws one page, counted from 1, or every page for 0.
func renderPDFPages(ctx context.Context, body []byte, size, only int, each func(index int, page *image.RGBA) error) (int, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	arguments := []string{"-scale-to", fmt.Sprint(size)}
	if only > 0 {
		arguments = append(arguments, "-f", fmt.Sprint(only), "-l", fmt.Sprint(only))
	}
	command := exec.CommandContext(ctx, "pdftoppm", arguments...)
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

// redactionBox is a bar to paint over, in points from the top left corner.
type redactionBox struct {
	X0 float64 `json:"x0"`
	Y0 float64 `json:"y0"`
	X1 float64 `json:"x1"`
	Y1 float64 `json:"y1"`
	// Label is a placeholder written into the bar of a pseudonymized passage.
	Label string `json:"label,omitempty"`
}

const maxRedactionBoxes = 20000

// Pseudonymized passages are painted light and carry their placeholder.
var (
	pseudonymFill  = color.RGBA{R: 0xe6, G: 0xed, B: 0xff, A: 0xff}
	pseudonymInk   = color.RGBA{R: 0x1d, G: 0x4f, B: 0xd8, A: 0xff}
	redactionLabel = regexp.MustCompile(`^\[[A-Z]{1,24}_\d{1,5}\]$`)
)

// checkRedactionBoxes makes sure the bars belong to the pages: one list per
// page, and every bar on its page.
func checkRedactionBoxes(pages []redactionPage, boxes [][]redactionBox) error {
	if len(boxes) != len(pages) {
		return errRedactionRange
	}
	total := 0
	for index, bars := range boxes {
		total += len(bars)
		if total > maxRedactionBoxes {
			return errRedactionRange
		}
		// A rotated page swaps its sides only once it is drawn.
		side := max(pages[index].Width, pages[index].Height)
		for _, bar := range bars {
			for _, value := range []float64{bar.X0, bar.Y0, bar.X1, bar.Y1} {
				if math.IsNaN(value) || math.IsInf(value, 0) {
					return errRedactionRange
				}
			}
			if bar.X1 <= bar.X0 || bar.Y1 <= bar.Y0 || bar.X0 < -10 || bar.Y0 < -10 || bar.X1 > side+10 || bar.Y1 > side+10 {
				return errRedactionRange
			}
			if bar.Label != "" && !redactionLabel.MatchString(bar.Label) {
				return errRedactionRange
			}
		}
	}
	return nil
}

// redactDocument builds a new PDF from page images in which the given bars
// are painted over. The result holds no text, metadata, attachments or other
// parts of the original file, so a redacted word cannot be recovered from it.
// The bars come from the review, which knows the words of scanned pages too.
//
// With pseudonyms, the bars are painted light and show their placeholder.
func redactDocument(ctx context.Context, doc *uploadedDocument, boxes [][]redactionBox, pseudonyms bool) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, redactionPDFTimeout)
	defer cancel()
	// The page sizes only; scanned pages have no words here.
	pages, err := doc.layout(ctx, documentLimits{
		characters: math.MaxInt, pages: maxRedactionPages,
		tooLong: errRedactionTooLong, tooMany: errRedactionPages,
	})
	if err != nil {
		return nil, err
	}
	if err := checkRedactionBoxes(pages, boxes); err != nil {
		return nil, err
	}

	pdf := &gopdf.GoPdf{}
	pdf.Start(gopdf.Config{Unit: gopdf.UnitPT, PageSize: *gopdf.PageSizeA4})
	count, err := doc.render(ctx, redactionExportSize, func(index int, rendered *image.RGBA) error {
		if index >= len(pages) {
			return errRedactionRange
		}
		page := &pages[index]
		page.turnToImage(rendered.Bounds())
		scaleX := float64(rendered.Bounds().Dx()) / page.Width
		scaleY := float64(rendered.Bounds().Dy()) / page.Height
		for _, box := range boxes[index] {
			area := image.Rect(
				int(math.Floor(box.X0*scaleX)), int(math.Floor(box.Y0*scaleY)),
				int(math.Ceil(box.X1*scaleX)), int(math.Ceil(box.Y1*scaleY)),
			).Intersect(rendered.Bounds())
			if !pseudonyms {
				draw.Draw(rendered, area, image.NewUniform(color.Black), image.Point{}, draw.Src)
				continue
			}
			draw.Draw(rendered, area, image.NewUniform(pseudonymFill), image.Point{}, draw.Src)
			if box.Label != "" {
				drawLabel(rendered, area, box.Label)
			}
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

func writeRedactionPDFError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, errRedactionTooLong), errors.Is(err, errRedactionPages),
		errors.Is(err, errCompareTooLong), errors.Is(err, errComparePages),
		errors.Is(err, errOCRPages), errors.Is(err, errPictureTooLarge):
		writeError(c, http.StatusRequestEntityTooLarge, err)
	case errors.Is(err, errRedactionNoText), errors.Is(err, errOCRUnavailable), errors.Is(err, errDocumentUnreadable):
		writeError(c, http.StatusUnprocessableEntity, err)
	case errors.Is(err, errRedactionRange):
		writeError(c, http.StatusBadRequest, err)
	case errors.Is(err, context.DeadlineExceeded):
		writeError(c, http.StatusGatewayTimeout, fmt.Errorf("reading the document took too long"))
	default:
		writeError(c, http.StatusUnprocessableEntity, fmt.Errorf("the PDF could not be read"))
	}
}

// exportRedactedPDF takes the original file and, for each page, the bars to
// paint over. Neither the file nor the result is stored.
func (a *App) exportRedactedPDF(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxRedactionFile+(2<<20))
	form, err := c.Request.MultipartReader()
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a document upload is required"))
		return
	}
	var boxes [][]redactionBox
	var body []byte
	var name, style string
	for {
		part, err := form.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err == nil {
			err = readRedactionExportPart(part, &boxes, &body, &name, &style)
		}
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("the upload could not be read"))
			return
		}
	}
	if body == nil || boxes == nil || !isPagedFile(strings.ToLower(filepath.Ext(name))) {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a document upload is required"))
		return
	}
	doc, err := openDocument(name, body)
	if err == nil {
		body, err = redactDocument(c.Request.Context(), doc, boxes, style == "pseudonym")
	}
	if err != nil {
		writeRedactionPDFError(c, err)
		return
	}
	c.Data(http.StatusOK, "application/pdf", body)
}

func readRedactionExportPart(part *multipart.Part, boxes *[][]redactionBox, body *[]byte, name, style *string) (err error) {
	switch part.FormName() {
	case "style":
		value, err := io.ReadAll(io.LimitReader(part, 32))
		*style = string(value)
		return err
	case "boxes":
		return json.NewDecoder(io.LimitReader(part, 2<<20)).Decode(boxes)
	case "file":
		*name = part.FileName()
		*body, err = io.ReadAll(io.LimitReader(part, maxRedactionFile+1))
		if err == nil && len(*body) > maxRedactionFile {
			err = fmt.Errorf("the file exceeds 10 MiB")
		}
		return err
	}
	return nil
}
