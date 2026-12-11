package server

import (
	"regexp"
	"sort"
	"strings"
	"unicode"

	"github.com/google/uuid"
)

// Aligning a recorded sitting with its protocol: both say the same thing, the protocol
// edited and without times, the recording verbatim with times. Word sequences that
// occur exactly once on both sides are anchors; the longest run of anchors in the same
// order on both sides ties protocol words to moments of the recording. From the anchors
// the protocol gets real times, the recorded voices get the names the protocol gives
// them, and the stretches between close anchors show how far the transcript strays
// from the official wording.

const (
	alignGram          = 5   // words per anchor sequence
	alignMinAnchors    = 20  // fewer anchors than this is no alignment
	alignCompareSpan   = 300 // anchors further apart (in words) are not compared word by word
	alignAlignedGapMs  = 180_000
	alignNameMinShare  = 0.6
	alignNameMinVotes  = 8
	alignFallbackPace  = protocolDefaultMsPerWord
	alignMinLineLength = 500
	alignPauseMs       = 30_000 // a gap this much longer than its words is a pause
)

// alignSegment is one line of the recording.
type alignSegment struct {
	SpeakerID uuid.UUID // uuid.Nil when unknown; merged speakers resolved
	Text      string
	StartMs   int64
	EndMs     int64
}

type alignAnchor struct{ P, L int } // protocol and recording word positions

type protocolAlignment struct {
	Anchors int
	// LineStarts holds per protocol line its time in the recording. Lines said before
	// the recording began lie before it: their times are negative.
	LineStarts   []int64
	LineEnds     []int64
	AlignedLines int
	// WordErrorRate compares the transcript with the protocol where both are close
	// anchors apart; -1 when nothing could be compared.
	WordErrorRate float64
	ComparedWords int
	// Votes counts, per recorded speaker, the anchors heard in each protocol speaker's lines.
	Votes map[uuid.UUID]map[int]int
}

var (
	alignComment = regexp.MustCompile(`\([^()]*\)`)
	alignNumber  = strings.NewReplacer("ß", "ss", "ä", "ae", "ö", "oe", "ü", "ue")
)

// alignWords lower-cases a text, folds umlauts and splits it into words, dropping
// punctuation. Protocol text loses its bracketed interjections first.
func alignWords(text string, protocol bool) []string {
	if protocol {
		text = alignComment.ReplaceAllString(text, " ")
	}
	text = alignNumber.Replace(strings.ToLower(text))
	return strings.FieldsFunc(text, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}

// alignAnchors finds the word sequences that occur once on both sides and keeps the
// longest run of them that is in the same order on both sides.
func alignAnchors(protocolWords, liveWords []string) []alignAnchor {
	gram := func(words []string, i int) string { return strings.Join(words[i:i+alignGram], " ") }
	count := func(words []string) map[string]int {
		positions := map[string]int{}
		for i := 0; i+alignGram <= len(words); i++ {
			key := gram(words, i)
			if _, seen := positions[key]; seen {
				positions[key] = -1
			} else {
				positions[key] = i
			}
		}
		return positions
	}
	inProtocol, inLive := count(protocolWords), count(liveWords)
	var pairs []alignAnchor
	for key, p := range inProtocol {
		if l, ok := inLive[key]; ok && p >= 0 && l >= 0 {
			pairs = append(pairs, alignAnchor{P: p, L: l})
		}
	}
	sort.Slice(pairs, func(i, j int) bool { return pairs[i].P < pairs[j].P })
	// Longest increasing subsequence of recording positions, in protocol order.
	tails := []int{} // index into pairs of the smallest tail of each length
	previous := make([]int, len(pairs))
	for i, pair := range pairs {
		n := sort.Search(len(tails), func(k int) bool { return pairs[tails[k]].L >= pair.L })
		previous[i] = -1
		if n > 0 {
			previous[i] = tails[n-1]
		}
		if n == len(tails) {
			tails = append(tails, i)
		} else {
			tails[n] = i
		}
	}
	if len(tails) == 0 {
		return nil
	}
	out := make([]alignAnchor, len(tails))
	for i, k := len(tails)-1, tails[len(tails)-1]; i >= 0; i, k = i-1, previous[k] {
		out[i] = pairs[k]
	}
	return out
}

// wordEditDistance is the Levenshtein distance between two word lists.
func wordEditDistance(a, b []string) int {
	row := make([]int, len(b)+1)
	for j := range row {
		row[j] = j
	}
	for i := 1; i <= len(a); i++ {
		diagonal := row[0]
		row[0] = i
		for j := 1; j <= len(b); j++ {
			cost := 1
			if a[i-1] == b[j-1] {
				cost = 0
			}
			next := min(row[j]+1, row[j-1]+1, diagonal+cost)
			diagonal = row[j]
			row[j] = next
		}
	}
	return row[len(b)]
}

// alignProtocol ties the protocol's lines to the recording.
func alignProtocol(lines []protocolLine, segments []alignSegment) protocolAlignment {
	result := protocolAlignment{WordErrorRate: -1, Votes: map[uuid.UUID]map[int]int{}}

	var protocolWords []string
	var protocolLineOf []int
	lineFirst := make([]int, len(lines)) // first word of each line, or -1
	for i, line := range lines {
		words := alignWords(line.Text, true)
		lineFirst[i] = -1
		if len(words) > 0 {
			lineFirst[i] = len(protocolWords)
		}
		for range words {
			protocolLineOf = append(protocolLineOf, i)
		}
		protocolWords = append(protocolWords, words...)
	}
	var liveWords []string
	var liveTime []int64
	var liveSegmentOf []int
	for s, segment := range segments {
		words := alignWords(segment.Text, false)
		span := max(segment.EndMs-segment.StartMs, 0)
		for i := range words {
			liveTime = append(liveTime, segment.StartMs+span*int64(2*i+1)/int64(2*len(words)))
			liveSegmentOf = append(liveSegmentOf, s)
		}
		liveWords = append(liveWords, words...)
	}

	anchors := alignAnchors(protocolWords, liveWords)
	result.Anchors = len(anchors)
	if len(anchors) < alignMinAnchors {
		return result
	}

	// Recording time of a protocol word: between anchors linear, outside them at a
	// usual speaking pace.
	timeAt := func(p int) int64 {
		k := sort.Search(len(anchors), func(i int) bool { return anchors[i].P > p })
		switch {
		case k == 0:
			// Before the first anchor: the recording may have begun mid-sitting, so the
			// time runs on backwards, below zero if need be.
			return liveTime[anchors[0].L] - int64(anchors[0].P-p)*alignFallbackPace
		case k == len(anchors):
			last := anchors[len(anchors)-1]
			return liveTime[last.L] + int64(p-last.P)*alignFallbackPace
		}
		before, after := anchors[k-1], anchors[k]
		t0, t1 := liveTime[before.L], liveTime[after.L]
		words := int64(after.P - before.P)
		if t1-t0 > words*alignFallbackPace*2+alignPauseMs {
			// Far more time than words: a pause (a break, an unrecorded stretch). Pauses
			// fall between speeches, so the anchor's line runs on from the earlier
			// anchor and the lines after it lead up to the later one.
			if protocolLineOf[p] == protocolLineOf[before.P] {
				return min(t0+int64(p-before.P)*alignFallbackPace, t1)
			}
			return max(t1-int64(after.P-p)*alignFallbackPace, t0)
		}
		return t0 + (t1-t0)*int64(p-before.P)/words
	}
	// alignedAt: the word lies on an anchor or between two anchors close in time.
	alignedAt := func(p int) bool {
		k := sort.Search(len(anchors), func(i int) bool { return anchors[i].P > p })
		if k == 0 || k == len(anchors) {
			return k > 0 && anchors[k-1].P+alignGram > p
		}
		return liveTime[anchors[k].L]-liveTime[anchors[k-1].L] <= alignAlignedGapMs
	}

	result.LineStarts = make([]int64, len(lines))
	result.LineEnds = make([]int64, len(lines))
	// Every line starts after the one before, so the times alone keep the protocol's
	// order: lines sharing a time would come back in any order.
	cursor := timeAt(0) - 1 // there are words: there are anchors
	for i := range lines {
		cursor++
		if lineFirst[i] >= 0 {
			cursor = max(cursor, timeAt(lineFirst[i]))
			if alignedAt(lineFirst[i]) {
				result.AlignedLines++
			}
		}
		result.LineStarts[i] = cursor
	}
	for i := range lines {
		end := result.LineStarts[i] + alignMinLineLength
		if i+1 < len(lines) {
			end = max(result.LineStarts[i+1], end)
		} else if len(protocolWords) > 0 {
			end = max(timeAt(len(protocolWords)-1)+alignFallbackPace, end)
		}
		result.LineEnds[i] = end
	}

	// Speakers: each anchor is a moment where a recorded voice says a protocol line.
	for _, anchor := range anchors {
		speaker := segments[liveSegmentOf[anchor.L]].SpeakerID
		protocolSpeaker := lines[protocolLineOf[anchor.P]].Speaker
		if speaker == uuid.Nil || protocolSpeaker < 0 {
			continue
		}
		if result.Votes[speaker] == nil {
			result.Votes[speaker] = map[int]int{}
		}
		result.Votes[speaker][protocolSpeaker]++
	}

	// Word errors between close anchors.
	var mistakes int
	for i := 0; i+1 < len(anchors); i++ {
		a, b := anchors[i], anchors[i+1]
		if b.P-a.P > alignCompareSpan || b.L-a.L > alignCompareSpan {
			continue
		}
		mistakes += wordEditDistance(liveWords[a.L:b.L], protocolWords[a.P:b.P])
		result.ComparedWords += b.P - a.P
	}
	if result.ComparedWords > 0 {
		result.WordErrorRate = float64(mistakes) / float64(result.ComparedWords)
	}
	return result
}

// speakerNamesFromVotes picks, for each recorded speaker, the protocol speaker it was
// heard as most of the time, when that is clear.
func speakerNamesFromVotes(votes map[uuid.UUID]map[int]int) map[uuid.UUID]int {
	out := map[uuid.UUID]int{}
	for speaker, counts := range votes {
		best, bestVotes, total := -1, 0, 0
		for protocolSpeaker, n := range counts {
			total += n
			if n > bestVotes || (n == bestVotes && protocolSpeaker < best) {
				best, bestVotes = protocolSpeaker, n
			}
		}
		if bestVotes >= alignNameMinVotes && float64(bestVotes) >= alignNameMinShare*float64(total) {
			out[speaker] = best
		}
	}
	return out
}
