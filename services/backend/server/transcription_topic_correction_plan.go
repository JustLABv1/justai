package server

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/google/uuid"
)

// topicSpan is where an agenda item sits in the recording.
type topicSpan struct {
	ID     uuid.UUID
	Status string // planned, active or done
	Start  *int64
	End    *int64 // nil while active
}

// topicSpanChange is the new place of one item. Reset: it did not run there and is
// planned again.
type topicSpanChange struct {
	ID     uuid.UUID
	Status string
	Start  *int64
	End    *int64
	Reset  bool
}

// topicCorrectionSlack: an item that began this close to the corrected call is the
// item wrongly placed there, even when its start is a line earlier or later.
const topicCorrectionSlack = 60_000

// planTopicCorrection places target at [start, end) and moves the items around it out
// of the way. An item that began before start ends there; one that runs on past end
// starts there; one entirely inside the new range did not run and is reset. Without
// end the target runs up to the next recorded item, stays open when it replaces the
// running item, or ends where the items it replaced ended.
func planTopicCorrection(spans []topicSpan, target uuid.UUID, start int64, end *int64, sessionLive bool, lastOffset int64) ([]topicSpanChange, error) {
	return planTopicCorrectionWithin(spans, target, start, end, sessionLive, lastOffset, topicCorrectionSlack)
}

// planTopicCorrectionWithin is planTopicCorrection with the slack an item may have
// begun before or after start and still count as the one wrongly placed there: wide
// for times the chat model read, none for a line the owner pointed at.
func planTopicCorrectionWithin(spans []topicSpan, target uuid.UUID, start int64, end *int64, sessionLive bool, lastOffset, slack int64) ([]topicSpanChange, error) {
	if end != nil && *end <= start {
		return nil, fmt.Errorf("the end must come after the start")
	}
	var (
		changes   []topicSpanChange
		replaced  bool  // the running item was replaced or cut
		resetEnds int64 // where the reset items ended
		targetWas topicSpan
	)
	kept := map[uuid.UUID]topicSpan{}
	for _, span := range spans {
		if span.ID == target {
			targetWas = span
			continue
		}
		if span.Start == nil || span.Status == "planned" {
			continue
		}
		spanStart := *span.Start
		spanEnd := span.End
		switch {
		case spanStart < start-slack:
			// It began before the target. If it reaches into the target, it ends where
			// the target begins; should it have run on after the target, that tail is
			// lost, since an item has one range.
			if spanEnd != nil && *spanEnd <= start {
				kept[span.ID] = span
				continue
			}
			at := start
			changes = append(changes, topicSpanChange{ID: span.ID, Status: "done", Start: span.Start, End: &at})
			replaced = replaced || span.Status == "active"
			kept[span.ID] = topicSpan{ID: span.ID, Status: "done", Start: span.Start, End: &at}
		case end == nil && spanStart > start+slack,
			end != nil && spanStart >= *end:
			kept[span.ID] = span // after the target: it bounds it
		case end != nil && (spanEnd == nil || *spanEnd > *end):
			// It runs on after the target: it now begins where the target ends.
			at := *end
			changes = append(changes, topicSpanChange{ID: span.ID, Status: span.Status, Start: &at, End: spanEnd})
			kept[span.ID] = topicSpan{ID: span.ID, Status: span.Status, Start: &at, End: spanEnd}
		default:
			// It began at the target's call (the wrongly placed item) or lies inside it.
			changes = append(changes, topicSpanChange{ID: span.ID, Status: "planned", Reset: true})
			replaced = replaced || span.Status == "active"
			if spanEnd != nil && *spanEnd > resetEnds {
				resetEnds = *spanEnd
			}
		}
	}

	change := topicSpanChange{ID: target, Status: "done", Start: &start}
	switch {
	case end != nil:
		change.End = end
	default:
		var next *int64
		for _, span := range kept {
			if span.Start != nil && *span.Start > start && (next == nil || *span.Start < *next) {
				value := *span.Start
				next = &value
			}
		}
		switch {
		case next != nil:
			change.End = next
		case replaced || targetWas.Status == "active":
			change.Status = "active"
		case resetEnds > start:
			change.End = &resetEnds
		case sessionLive:
			change.Status = "active"
		case lastOffset > start:
			change.End = &lastOffset
		default:
			return nil, fmt.Errorf("nothing was recorded after %s", offsetClock(start))
		}
	}
	if change.End != nil && *change.End <= start {
		return nil, fmt.Errorf("the topic would have no length")
	}
	return append(changes, change), nil
}

var (
	clockOffset   = regexp.MustCompile(`^(?:(\d+):)?(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?$`)
	millisOffset  = regexp.MustCompile(`^(\d+)\s*ms$`)
	numericOffset = regexp.MustCompile(`^\d+$`)
)

// parseRecordingOffset reads a time in the recording: "2:30:40", "150:40" or a
// millisecond value as the transcript lines give it ("9040000ms" or 9040000).
func parseRecordingOffset(raw string) (int64, error) {
	value := strings.TrimSpace(strings.ToLower(raw))
	if m := millisOffset.FindStringSubmatch(value); m != nil {
		return strconv.ParseInt(m[1], 10, 64)
	}
	if numericOffset.MatchString(value) {
		return strconv.ParseInt(value, 10, 64)
	}
	m := clockOffset.FindStringSubmatch(value)
	if m == nil {
		return 0, fmt.Errorf("%q is not a time in the recording; use h:mm:ss or milliseconds", raw)
	}
	hours, _ := strconv.ParseInt(firstNonEmptyString(m[1], "0"), 10, 64)
	minutes, _ := strconv.ParseInt(m[2], 10, 64)
	seconds, _ := strconv.ParseInt(m[3], 10, 64)
	if m[1] != "" && minutes > 59 || seconds > 59 {
		return 0, fmt.Errorf("%q is not a valid time", raw)
	}
	millis := int64(0)
	if m[4] != "" {
		fraction := (m[4] + "00")[:3]
		millis, _ = strconv.ParseInt(fraction, 10, 64)
	}
	return ((hours*60+minutes)*60+seconds)*1000 + millis, nil
}

var quoteNoise = regexp.MustCompile(`[^\p{L}\p{N}]+`)

// normalizeQuote compares quoted words regardless of case, punctuation and spacing.
func normalizeQuote(text string) string {
	return strings.TrimSpace(quoteNoise.ReplaceAllString(strings.ToLower(text), " "))
}
