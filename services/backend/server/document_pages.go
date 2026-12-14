package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png"
	"path/filepath"
	"strings"
	"unicode"
	"unicode/utf8"

	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/tiff"
	_ "golang.org/x/image/webp"
)

const (
	// A picture becomes a page whose long side is that of A4, in points.
	picturePageSide  = 842
	maxPicturePixels = 60_000_000
)

var errPictureTooLarge = errors.New("the image is too large")

// documentLimits bounds how much of a document a tool reads.
type documentLimits struct {
	characters, pages int
	tooLong, tooMany  error
}

var redactionLimits = documentLimits{
	characters: maxRedactionCharacters, pages: maxRedactionPages,
	tooLong: errRedactionTooLong, tooMany: errRedactionPages,
}

// uploadedDocument is a PDF or a single picture, such as a photographed letter.
type uploadedDocument struct {
	pdf     []byte
	picture image.Image
}

func isPictureFile(extension string) bool {
	switch extension {
	case ".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff":
		return true
	}
	return false
}

func isPagedFile(extension string) bool {
	return extension == ".pdf" || isPictureFile(extension)
}

func openDocument(name string, body []byte) (*uploadedDocument, error) {
	if !isPictureFile(strings.ToLower(filepath.Ext(name))) {
		return &uploadedDocument{pdf: body}, nil
	}
	config, _, err := image.DecodeConfig(bytes.NewReader(body))
	if err != nil {
		return nil, errDocumentUnreadable
	}
	if config.Width < 1 || config.Height < 1 || config.Width*config.Height > maxPicturePixels {
		return nil, errPictureTooLarge
	}
	picture, _, err := image.Decode(bytes.NewReader(body))
	if err != nil {
		return nil, errDocumentUnreadable
	}
	return &uploadedDocument{picture: uprightPicture(picture, jpegOrientation(body))}, nil
}

var errDocumentUnreadable = errors.New("the document could not be read")

// layout returns the pages with the words of their text layer. A picture has
// one page and no words.
func (d *uploadedDocument) layout(ctx context.Context, limits documentLimits) ([]redactionPage, error) {
	if d.pdf != nil {
		return readPDFWords(ctx, d.pdf, limits)
	}
	bounds := d.picture.Bounds()
	scale := picturePageSide / float64(max(bounds.Dx(), bounds.Dy()))
	return []redactionPage{{
		Width: float64(bounds.Dx()) * scale, Height: float64(bounds.Dy()) * scale,
		Words: []redactionWord{},
	}}, nil
}

// render draws every page with the given long side and hands them on one by one.
func (d *uploadedDocument) render(ctx context.Context, size int, each func(index int, page *image.RGBA) error) (int, error) {
	if d.pdf != nil {
		return renderRedactionPDF(ctx, d.pdf, size, each)
	}
	if err := each(0, scalePicture(d.picture, size)); err != nil {
		return 0, err
	}
	return 1, nil
}

// renderPage draws a single page.
func (d *uploadedDocument) renderPage(ctx context.Context, index, size int) (*image.RGBA, error) {
	if d.pdf == nil {
		return scalePicture(d.picture, size), nil
	}
	var page *image.RGBA
	_, err := renderPDFPages(ctx, d.pdf, size, index+1, func(_ int, rendered *image.RGBA) error {
		page = rendered
		return nil
	})
	if err == nil && page == nil {
		err = fmt.Errorf("the PDF could not be rendered completely")
	}
	return page, err
}

// readDocumentPages reads the words of every page. Pages without a text layer,
// or every page when forced, go through text recognition. With images, each
// page also gets a preview picture.
func readDocumentPages(ctx context.Context, doc *uploadedDocument, limits documentLimits, forceOCR, images bool) ([]redactionPage, error) {
	layoutCtx, cancel := context.WithTimeout(ctx, redactionPDFTimeout)
	pages, err := doc.layout(layoutCtx, limits)
	cancel()
	if err != nil {
		return nil, err
	}
	var missing []int
	for index, page := range pages {
		if forceOCR || len(page.Words) == 0 {
			missing = append(missing, index)
		}
	}
	if len(missing) > 0 {
		err := recognizePages(ctx, doc, pages, missing)
		// A document that has text of its own stays usable without recognition.
		if errors.Is(err, errOCRUnavailable) && !forceOCR && len(missing) < len(pages) {
			err = nil
		}
		if err != nil {
			return nil, err
		}
	}
	characters := 0
	for _, page := range pages {
		for _, word := range page.Words {
			characters += utf8.RuneCountInString(word.Text) + 1
		}
	}
	if characters == 0 {
		return nil, errRedactionNoText
	}
	if characters > limits.characters {
		return nil, limits.tooLong
	}
	if !images {
		return pages, nil
	}

	renderCtx, cancel := context.WithTimeout(ctx, redactionPDFTimeout)
	defer cancel()
	count, err := doc.render(renderCtx, redactionPreviewSize, func(index int, page *image.RGBA) error {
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

// documentText joins the words of the pages into reading text: lines of a
// paragraph run on, paragraphs stand on their own lines and pages are
// separated by an empty line. Recognized pages keep every line, with an empty
// line between paragraphs. A word split by a hyphen at the end of a line is
// joined again.
func documentText(pages []redactionPage) []string {
	texts := make([]string, len(pages))
	for index, page := range pages {
		var text []byte
		for i, word := range page.Words {
			if i > 0 {
				previous := page.Words[i-1]
				switch {
				case previous.Block != word.Block && page.OCR:
					text = append(text, '\n', '\n')
				case previous.Block != word.Block:
					text = append(text, '\n')
				case previous.Line != word.Line && joinsHyphenation(previous.Text, word.Text):
					text = text[:len(text)-1]
				// Recognized pages keep their lines: forms, addresses and
				// tables read wrongly once their lines run together.
				case previous.Line != word.Line && page.OCR:
					text = append(text, '\n')
				default:
					text = append(text, ' ')
				}
			}
			text = append(text, word.Text...)
		}
		texts[index] = string(text)
	}
	return texts
}

// joinsHyphenation tells whether a line ending in a hyphen continues the word.
// "Bund- und Länder" keeps its hyphen: the next word is a conjunction.
func joinsHyphenation(end, next string) bool {
	if utf8.RuneCountInString(end) < 3 || !strings.HasSuffix(end, "-") || strings.HasSuffix(end, "--") {
		return false
	}
	first, _ := utf8.DecodeRuneInString(next)
	if !unicode.IsLower(first) {
		return false
	}
	switch strings.TrimRight(next, ",.;:") {
	case "und", "oder", "bzw", "sowie", "bis", "als", "noch", "wie", "and", "or", "to":
		return false
	}
	before, _ := utf8.DecodeLastRuneInString(strings.TrimSuffix(end, "-"))
	return unicode.IsLetter(before)
}

func scalePicture(picture image.Image, size int) *image.RGBA {
	bounds := picture.Bounds()
	scale := float64(size) / float64(max(bounds.Dx(), bounds.Dy()))
	width := max(int(float64(bounds.Dx())*scale+0.5), 1)
	height := max(int(float64(bounds.Dy())*scale+0.5), 1)
	page := image.NewRGBA(image.Rect(0, 0, width, height))
	// Transparent areas of a picture are paper.
	for i := range page.Pix {
		page.Pix[i] = 255
	}
	xdraw.BiLinear.Scale(page, page.Bounds(), picture, bounds, xdraw.Over, nil)
	return page
}

// jpegOrientation reads the EXIF orientation of a JPEG photo, 1 if it has none.
// Phones store photos sideways and leave turning them to the viewer.
func jpegOrientation(body []byte) int {
	if len(body) < 4 || body[0] != 0xFF || body[1] != 0xD8 {
		return 1
	}
	for offset := 2; offset+4 <= len(body) && body[offset] == 0xFF; {
		marker := body[offset+1]
		length := int(binary.BigEndian.Uint16(body[offset+2:]))
		if marker == 0xDA || length < 2 || offset+2+length > len(body) {
			return 1
		}
		segment := body[offset+4 : offset+2+length]
		if marker == 0xE1 && len(segment) > 14 && string(segment[:6]) == "Exif\x00\x00" {
			return exifOrientation(segment[6:])
		}
		offset += 2 + length
	}
	return 1
}

func exifOrientation(tiff []byte) int {
	var order binary.ByteOrder
	switch string(tiff[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
		order = binary.BigEndian
	default:
		return 1
	}
	directory := int(order.Uint32(tiff[4:]))
	if directory < 8 || directory+2 > len(tiff) {
		return 1
	}
	count := int(order.Uint16(tiff[directory:]))
	for i := range count {
		entry := directory + 2 + i*12
		if entry+12 > len(tiff) {
			break
		}
		if order.Uint16(tiff[entry:]) == 0x0112 {
			if value := int(order.Uint16(tiff[entry+8:])); value >= 1 && value <= 8 {
				return value
			}
		}
	}
	return 1
}

// uprightPicture applies an EXIF orientation, so the page stands as the photo
// was taken.
func uprightPicture(picture image.Image, orientation int) image.Image {
	if orientation <= 1 || orientation > 8 {
		return picture
	}
	bounds := picture.Bounds()
	width, height := bounds.Dx(), bounds.Dy()
	turned := orientation >= 5
	target := image.NewRGBA(image.Rect(0, 0, width, height))
	if turned {
		target = image.NewRGBA(image.Rect(0, 0, height, width))
	}
	for y := range height {
		for x := range width {
			var tx, ty int
			switch orientation {
			case 2:
				tx, ty = width-1-x, y
			case 3:
				tx, ty = width-1-x, height-1-y
			case 4:
				tx, ty = x, height-1-y
			case 5:
				tx, ty = y, x
			case 6:
				tx, ty = height-1-y, x
			case 7:
				tx, ty = height-1-y, width-1-x
			case 8:
				tx, ty = y, width-1-x
			}
			target.Set(tx, ty, picture.At(bounds.Min.X+x, bounds.Min.Y+y))
		}
	}
	return target
}
