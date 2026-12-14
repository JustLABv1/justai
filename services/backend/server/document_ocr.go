package server

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"io"
	"os"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
)

const (
	// The long side of a page image for text recognition. A4 at about 250 dpi.
	ocrRenderSize = 3000
	maxOCRPages   = 40
	ocrTimeout    = 3 * time.Minute
	// Words recognized with less confidence are mostly specks and lines.
	ocrMinConfidence = 10
	// A word of symbols only must be read with more confidence to count.
	ocrMinSymbolConfidence = 60
)

var (
	errOCRPages       = errors.New("more than 40 pages need text recognition")
	errOCRUnavailable = errors.New("the document contains no text and text recognition is unavailable")
)

// ocrLanguages returns the installed languages text recognition uses, joined
// for tesseract, or "" when tesseract or both languages are missing.
var ocrLanguages = sync.OnceValue(func() string {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	output, err := exec.CommandContext(ctx, "tesseract", "--list-langs").Output()
	if err != nil {
		return ""
	}
	installed := map[string]bool{}
	for _, line := range strings.Split(string(output), "\n") {
		installed[strings.TrimSpace(line)] = true
	}
	var chosen []string
	for _, language := range []string{"deu", "eng"} {
		if installed[language] {
			chosen = append(chosen, language)
		}
	}
	return strings.Join(chosen, "+")
})

// recognizePages runs text recognition on the given pages, a few at a time.
// Each page is drawn on its own, so only the pages in work are in memory.
func recognizePages(ctx context.Context, doc *uploadedDocument, pages []redactionPage, indexes []int) error {
	languages := ocrLanguages()
	if languages == "" {
		return errOCRUnavailable
	}
	if len(indexes) > maxOCRPages {
		return errOCRPages
	}
	ctx, cancel := context.WithTimeout(ctx, ocrTimeout)
	defer cancel()

	workers := min(max(runtime.NumCPU()/2, 1), 4, len(indexes))
	queue := make(chan int)
	errs := make(chan error, workers)
	var wait sync.WaitGroup
	for range workers {
		wait.Go(func() {
			for index := range queue {
				picture, err := doc.renderPage(ctx, index, ocrRenderSize)
				if err == nil {
					pages[index].turnToImage(picture.Bounds())
					pages[index].Words, err = recognizeImage(ctx, picture, pages[index].Width, pages[index].Height, languages)
				}
				if err != nil {
					errs <- err
					cancel()
					return
				}
				pages[index].OCR = true
			}
		})
	}
send:
	for _, index := range indexes {
		select {
		case queue <- index:
		case <-ctx.Done():
			break send
		}
	}
	close(queue)
	wait.Wait()
	close(errs)
	if err := <-errs; err != nil {
		return err
	}
	return ctx.Err()
}

// recognizeImage reads the words on a page image with tesseract. The image
// goes in on stdin as grayscale and nothing is written to disk. Positions are
// returned in points of a page of the given size.
func recognizeImage(ctx context.Context, picture *image.RGBA, width, height float64, languages string) ([]redactionWord, error) {
	bounds := picture.Bounds()
	var gray bytes.Buffer
	gray.Grow(bounds.Dx()*bounds.Dy() + 32)
	fmt.Fprintf(&gray, "P5\n%d %d\n255\n", bounds.Dx(), bounds.Dy())
	for y := bounds.Min.Y; y < bounds.Max.Y; y++ {
		row := picture.Pix[(y-bounds.Min.Y)*picture.Stride:]
		for x := range bounds.Dx() {
			r, g, b := int(row[x*4]), int(row[x*4+1]), int(row[x*4+2])
			gray.WriteByte(byte((299*r + 587*g + 114*b) / 1000))
		}
	}

	command := exec.CommandContext(ctx, "tesseract", "stdin", "stdout", "-l", languages, "--psm", "3", "tsv")
	// One thread per page; pages are recognized in parallel instead.
	command.Env = append(os.Environ(), "OMP_THREAD_LIMIT=1")
	command.Stdin = &gray
	var stderr bytes.Buffer
	command.Stderr = &stderr
	stdout, err := command.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := command.Start(); err != nil {
		return nil, errOCRUnavailable
	}
	words, parseErr := parseTesseractTSV(io.LimitReader(stdout, 8<<20), width/float64(bounds.Dx()), height/float64(bounds.Dy()))
	if parseErr != nil {
		_, _ = io.Copy(io.Discard, stdout)
	}
	if err := errors.Join(parseErr, command.Wait()); err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, fmt.Errorf("text recognition failed: %w", err)
	}
	return words, nil
}

// parseTesseractTSV turns tesseract's word table into words. A paragraph
// becomes a block, so lines of one paragraph run on as in a PDF.
func parseTesseractTSV(reader io.Reader, scaleX, scaleY float64) ([]redactionWord, error) {
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 64<<10), 1<<20)
	words := []redactionWord{}
	lines, blocks := map[string]int{}, map[string]int{}
	header := true
	for scanner.Scan() {
		if header {
			header = false
			continue
		}
		fields := strings.Split(scanner.Text(), "\t")
		// level page block paragraph line word left top width height conf text
		if len(fields) < 12 || fields[0] != "5" {
			continue
		}
		text := strings.TrimSpace(strings.Join(fields[11:], " "))
		confidence, err := strconv.ParseFloat(fields[10], 64)
		if err != nil || confidence < ocrMinConfidence || text == "" {
			continue
		}
		// Stamps, logos, lines and checkboxes come out as stray symbols.
		if confidence < ocrMinSymbolConfidence && !strings.ContainsFunc(text, func(r rune) bool {
			return unicode.IsLetter(r) || unicode.IsDigit(r)
		}) {
			continue
		}
		var box [4]float64
		for i := range box {
			if box[i], err = strconv.ParseFloat(fields[6+i], 64); err != nil {
				return nil, fmt.Errorf("unexpected text recognition output")
			}
		}
		block := fields[2] + "." + fields[3]
		line := block + "." + fields[4]
		if _, ok := blocks[block]; !ok {
			blocks[block] = len(blocks) + 1
		}
		if _, ok := lines[line]; !ok {
			lines[line] = len(lines) + 1
		}
		words = append(words, redactionWord{
			Text: text, Line: lines[line], Block: blocks[block],
			X0: box[0] * scaleX, Y0: box[1] * scaleY,
			X1: (box[0] + box[2]) * scaleX, Y1: (box[1] + box[3]) * scaleY,
		})
	}
	return words, scanner.Err()
}
