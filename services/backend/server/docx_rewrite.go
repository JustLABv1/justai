package server

import (
	"archive/zip"
	"bytes"
	"errors"
	"fmt"
	"html"
	"io"
	"regexp"
	"sort"
	"strings"
)

// textReplacement replaces every occurrence of a passage. Spacing inside the
// passage may differ in the document, for example a line break in a name.
type textReplacement struct {
	Text        string `json:"text"`
	Replacement string `json:"replacement"`
}

const (
	maxReplacements   = 2000
	maxDOCXUnpacked   = 200 << 20
	maxDOCXPart       = 60 << 20
	docxRedactionMark = "████"
)

var errDOCXInvalid = errors.New("the DOCX file could not be read")

var (
	docxTextNode      = regexp.MustCompile(`<w:t(?:\s[^>]*)?>([^<]*)</w:t>|<w:t(?:\s[^>]*)?/>`)
	docxInstrNode     = regexp.MustCompile(`(<w:instrText(?:\s[^>]*)?>)([^<]*)(</w:instrText>)`)
	docxParagraphEnd  = regexp.MustCompile(`</w:p>`)
	docxDescription   = regexp.MustCompile(`(<(?:wp|pic):cNvPr|<wp:docPr)(\s[^>]*)>`)
	docxAttribute     = regexp.MustCompile(`\s(descr|title)="([^"]*)"`)
	docxRelTarget     = regexp.MustCompile(`(\sTarget=")([^"]*)(")`)
	docxCommentPart   = regexp.MustCompile(`^word/(comments[A-Za-z]*|people)\.xml$`)
	docxCommentRel    = regexp.MustCompile(`<Relationship\s[^>]*Target="(?:comments[A-Za-z]*|people)\.xml"[^>]*/>`)
	docxCommentType   = regexp.MustCompile(`<Override\s[^>]*PartName="/word/(?:comments[A-Za-z]*|people)\.xml"[^>]*/>`)
	docxCommentMarker = regexp.MustCompile(`<w:(?:commentRangeStart|commentRangeEnd|commentReference)(?:\s[^>]*)?/>`)
	// Tracked changes keep removed text and the names of their authors.
	docxRemovedEmpty = regexp.MustCompile(`<w:(?:del|moveFrom|moveFromRangeStart|moveFromRangeEnd|moveToRangeStart|moveToRangeEnd|ins|moveTo)(?:\s[^>]*)?/>`)
	docxRemoved      = regexp.MustCompile(`(?s)<w:(del|moveFrom)(?:\s[^>]*[^/])?>.*?</w:(?:del|moveFrom)>`)
	docxChanged      = regexp.MustCompile(`(?s)<w:(?:rPrChange|pPrChange|sectPrChange|tblPrChange|trPrChange|tcPrChange|tblGridChange|numberingChange)(?:\s[^>]*[^/])?>.*?</w:(?:rPrChange|pPrChange|sectPrChange|tblPrChange|trPrChange|tcPrChange|tblGridChange|numberingChange)>`)
	docxInsertedTag  = regexp.MustCompile(`</?w:(?:ins|moveTo)(?:\s[^>]*[^/])?>`)
	docxAppPersonal  = regexp.MustCompile(`(?s)<(Company|Manager)>.*?</(?:Company|Manager)>`)
	docxTextParts    = regexp.MustCompile(`^word/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$`)
)

const docxEmptyCore = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"></cp:coreProperties>`

const docxEmptyCustom = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"></Properties>`

// passageMatcher finds any of the passages, the longest first, so that a full
// name wins over a part of it.
type passageMatcher struct {
	pattern      *regexp.Regexp
	replacements []textReplacement
	found        []bool
}

func newPassageMatcher(replacements []textReplacement) (*passageMatcher, error) {
	if len(replacements) == 0 || len(replacements) > maxReplacements {
		return nil, errRedactionRange
	}
	sorted := make([]textReplacement, 0, len(replacements))
	for _, replacement := range replacements {
		if strings.TrimSpace(replacement.Text) == "" || len(replacement.Text) > 2000 || len(replacement.Replacement) > 200 {
			return nil, errRedactionRange
		}
		sorted = append(sorted, replacement)
	}
	sort.SliceStable(sorted, func(i, j int) bool { return len(sorted[i].Text) > len(sorted[j].Text) })
	alternatives := make([]string, len(sorted))
	for index, replacement := range sorted {
		words := strings.Fields(replacement.Text)
		for i, word := range words {
			words[i] = regexp.QuoteMeta(word)
		}
		alternatives[index] = "(" + strings.Join(words, `[\s\x{00a0}]+`) + ")"
	}
	pattern, err := regexp.Compile(strings.Join(alternatives, "|"))
	if err != nil {
		return nil, errRedactionRange
	}
	return &passageMatcher{pattern: pattern, replacements: sorted, found: make([]bool, len(sorted))}, nil
}

type passageMatch struct {
	start, end  int
	replacement string
}

func (m *passageMatcher) matches(text string) []passageMatch {
	var result []passageMatch
	for _, groups := range m.pattern.FindAllStringSubmatchIndex(text, -1) {
		for index := range m.replacements {
			if groups[2+index*2] >= 0 {
				m.found[index] = true
				result = append(result, passageMatch{groups[0], groups[1], m.replacements[index].Replacement})
				break
			}
		}
	}
	return result
}

func (m *passageMatcher) replaceAll(text string) string {
	matches := m.matches(text)
	var out strings.Builder
	cursor := 0
	for _, match := range matches {
		out.WriteString(text[cursor:match.start])
		out.WriteString(match.replacement)
		cursor = match.end
	}
	out.WriteString(text[cursor:])
	return out.String()
}

func (m *passageMatcher) unmatched() int {
	count := 0
	for _, found := range m.found {
		if !found {
			count++
		}
	}
	return count
}

var (
	xmlTextEscaper      = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;")
	xmlAttributeEscaper = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;")
)

func escapeXMLText(value string) string { return xmlTextEscaper.Replace(value) }

func escapeXMLAttribute(value string) string { return xmlAttributeEscaper.Replace(value) }

// rewriteDOCXText replaces passages in the text of a document part. Word
// splits a paragraph into runs at every change of formatting, so the text of
// a paragraph is matched as a whole and the replacement lands in the run
// where the passage starts.
func rewriteDOCXText(part string, matcher *passageMatcher) string {
	nodes := docxTextNode.FindAllStringSubmatchIndex(part, -1)
	ends := docxParagraphEnd.FindAllStringIndex(part, -1)
	var out strings.Builder
	cursor, nextEnd := 0, 0
	for first := 0; first < len(nodes); {
		// The nodes of one paragraph: up to the next end of a paragraph.
		last := first + 1
		for nextEnd < len(ends) && ends[nextEnd][0] < nodes[first][0] {
			nextEnd++
		}
		boundary := len(part)
		if nextEnd < len(ends) {
			boundary = ends[nextEnd][0]
		}
		for last < len(nodes) && nodes[last][0] < boundary {
			last++
		}
		texts := make([]string, last-first)
		var joined strings.Builder
		for i := first; i < last; i++ {
			if nodes[i][2] >= 0 {
				texts[i-first] = html.UnescapeString(part[nodes[i][2]:nodes[i][3]])
			}
			joined.WriteString(texts[i-first])
		}
		matches := matcher.matches(joined.String())
		if len(matches) > 0 {
			offset := 0
			for i := first; i < last; i++ {
				text := texts[i-first]
				start, end := offset, offset+len(text)
				var rewritten strings.Builder
				position := start
				for _, match := range matches {
					if match.end <= start || match.start >= end {
						continue
					}
					if match.start > position {
						rewritten.WriteString(text[position-start : match.start-start])
					}
					if match.start >= start {
						rewritten.WriteString(match.replacement)
					}
					position = min(match.end, end)
				}
				if position < end {
					rewritten.WriteString(text[position-start:])
				}
				offset = end
				if rewritten.String() == text {
					continue
				}
				out.WriteString(part[cursor:nodes[i][0]])
				out.WriteString(`<w:t xml:space="preserve">` + escapeXMLText(rewritten.String()) + `</w:t>`)
				cursor = nodes[i][1]
			}
		}
		first = last
	}
	out.WriteString(part[cursor:])
	return out.String()
}

// cleanDOCXPart removes comments and tracked changes from a document part and
// replaces the passages in its text, field codes and picture descriptions.
func cleanDOCXPart(part string, matcher *passageMatcher) string {
	part = docxCommentMarker.ReplaceAllString(part, "")
	part = docxRemoved.ReplaceAllString(part, "")
	part = docxChanged.ReplaceAllString(part, "")
	part = docxRemovedEmpty.ReplaceAllString(part, "")
	part = docxInsertedTag.ReplaceAllString(part, "")
	part = rewriteDOCXText(part, matcher)
	// Field codes such as HYPERLINK "mailto:…" carry addresses too.
	part = docxInstrNode.ReplaceAllStringFunc(part, func(node string) string {
		groups := docxInstrNode.FindStringSubmatch(node)
		return groups[1] + escapeXMLText(matcher.replaceAll(html.UnescapeString(groups[2]))) + groups[3]
	})
	return docxDescription.ReplaceAllStringFunc(part, func(element string) string {
		return docxAttribute.ReplaceAllStringFunc(element, func(attribute string) string {
			groups := docxAttribute.FindStringSubmatch(attribute)
			return " " + groups[1] + `="` + escapeXMLAttribute(matcher.replaceAll(html.UnescapeString(groups[2]))) + `"`
		})
	})
}

// rewriteDOCX returns a copy of a Word document in which every passage is
// replaced, keeping its formatting. Comments, tracked changes and document
// properties are removed, since they can name people the text does not show.
// It also returns how many passages were not found in the file.
func rewriteDOCX(body []byte, replacements []textReplacement) ([]byte, int, error) {
	matcher, err := newPassageMatcher(replacements)
	if err != nil {
		return nil, 0, err
	}
	reader, err := zip.NewReader(bytes.NewReader(body), int64(len(body)))
	if err != nil {
		return nil, 0, errDOCXInvalid
	}
	var unpacked uint64
	hasDocument := false
	for _, file := range reader.File {
		unpacked += file.UncompressedSize64
		hasDocument = hasDocument || file.Name == "word/document.xml"
	}
	if unpacked > maxDOCXUnpacked || !hasDocument {
		return nil, 0, errDOCXInvalid
	}

	var output bytes.Buffer
	writer := zip.NewWriter(&output)
	for _, file := range reader.File {
		if docxCommentPart.MatchString(file.Name) {
			continue
		}
		source, err := file.Open()
		if err != nil {
			return nil, 0, errDOCXInvalid
		}
		content, err := io.ReadAll(io.LimitReader(source, maxDOCXPart+1))
		_ = source.Close()
		if err != nil || len(content) > maxDOCXPart {
			return nil, 0, errDOCXInvalid
		}
		switch {
		case docxTextParts.MatchString(file.Name):
			content = []byte(cleanDOCXPart(string(content), matcher))
		case file.Name == "[Content_Types].xml":
			content = docxCommentType.ReplaceAll(content, nil)
		case file.Name == "word/_rels/document.xml.rels":
			content = docxCommentRel.ReplaceAll(content, nil)
			// Links to e-mail addresses and web pages.
			content = docxRelTarget.ReplaceAllFunc(content, func(attribute []byte) []byte {
				groups := docxRelTarget.FindSubmatch(attribute)
				return fmt.Appendf(nil, "%s%s%s", groups[1], escapeXMLAttribute(matcher.replaceAll(html.UnescapeString(string(groups[2])))), groups[3])
			})
		case file.Name == "docProps/core.xml":
			content = []byte(docxEmptyCore)
		case file.Name == "docProps/custom.xml":
			content = []byte(docxEmptyCustom)
		case file.Name == "docProps/app.xml":
			content = docxAppPersonal.ReplaceAll(content, nil)
		}
		// A fresh header: the original's comment and extra fields stay behind.
		target, err := writer.CreateHeader(&zip.FileHeader{Name: file.Name, Method: zip.Deflate, Modified: file.Modified.UTC()})
		if err != nil {
			return nil, 0, err
		}
		if _, err := target.Write(content); err != nil {
			return nil, 0, err
		}
	}
	if err := writer.Close(); err != nil {
		return nil, 0, err
	}
	return output.Bytes(), matcher.unmatched(), nil
}
