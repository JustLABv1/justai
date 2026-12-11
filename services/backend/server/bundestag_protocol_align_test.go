package server

import (
	"context"
	"math"
	"math/rand"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

// syntheticSitting builds a protocol of speeches and the recording of it: the
// recording says the same words at a known pace, mishears a share of them, misses the
// bracketed interjections and pauses for a break in the middle.
type syntheticSitting struct {
	protocol  plenaryProtocol
	segments  []alignSegment
	trueStart []int64 // recording time each protocol line was really said
	voices    []uuid.UUID
}

const syntheticPace = 400 // ms per word

func newSyntheticSitting(t *testing.T, mishear float64) syntheticSitting {
	t.Helper()
	random := rand.New(rand.NewSource(7))
	vocabulary := make([]string, 4000)
	for i := range vocabulary {
		vocabulary[i] = "wort" + strings.Repeat("x", i%7) + string(rune('a'+i%26)) + string(rune('a'+(i/26)%26)) + string(rune('a'+(i/676)%26))
	}
	s := syntheticSitting{voices: []uuid.UUID{uuid.New(), uuid.New(), uuid.New()}}
	s.protocol.Wahlperiode, s.protocol.Number = 21, 42
	s.protocol.Speakers = []protocolSpeaker{{Name: "Julia Klöckner", Role: "Präsidentin"}, {Name: "Anna Beispiel", Group: "SPD"}, {Name: "Bernd Muster", Group: "CDU/CSU"}}
	s.protocol.Items = []protocolItem{{Key: "top-1", Label: "TOP 1", Title: "Erstes"}, {Key: "top-2", Label: "TOP 2", Title: "Zweites"}}
	var clock int64 = 5_000 // the recording starts a little before the sitting
	for i := 0; i < 120; i++ {
		speaker := []int{0, 1, 2}[i%3]
		words := make([]string, 25+random.Intn(30))
		for w := range words {
			words[w] = vocabulary[random.Intn(len(vocabulary))]
		}
		item := 0
		if i >= 60 {
			item = 1
		}
		if i == 60 {
			clock += 10 * 60_000 // a ten-minute break between the items
		}
		text := strings.Join(words, " ") + "."
		if i%4 == 0 {
			text += " (Beifall bei der SPD)"
		}
		s.protocol.Lines = append(s.protocol.Lines, protocolLine{Speaker: speaker, Item: item, Text: text})
		s.trueStart = append(s.trueStart, clock)
		heard := make([]string, 0, len(words))
		for _, word := range words {
			if random.Float64() < mishear {
				heard = append(heard, "falsch"+word[:3])
			} else {
				heard = append(heard, word)
			}
		}
		duration := int64(len(words)) * syntheticPace
		s.segments = append(s.segments, alignSegment{SpeakerID: s.voices[speaker], Text: strings.Join(heard, " "), StartMs: clock, EndMs: clock + duration})
		clock += duration
	}
	return s
}

func TestAlignProtocolRecoversTimesNamesAndErrors(t *testing.T) {
	s := newSyntheticSitting(t, 0.1)
	alignment := alignProtocol(s.protocol.Lines, s.segments)
	if alignment.Anchors < 500 {
		t.Fatalf("anchors = %d", alignment.Anchors)
	}
	for i, start := range alignment.LineStarts {
		if diff := start - s.trueStart[i]; diff < -2_000 || diff > 2_000 {
			t.Fatalf("line %d starts at %d, said at %d", i, start, s.trueStart[i])
		}
		if alignment.LineEnds[i] < start {
			t.Fatalf("line %d ends before it starts", i)
		}
	}
	if alignment.AlignedLines < len(s.protocol.Lines)-2 {
		t.Fatalf("aligned lines = %d of %d", alignment.AlignedLines, len(s.protocol.Lines))
	}
	// One word in ten misheard; interjections are no words of the speech.
	if math.Abs(alignment.WordErrorRate-0.1) > 0.03 || alignment.ComparedWords < 3000 {
		t.Fatalf("word error rate = %.3f over %d words", alignment.WordErrorRate, alignment.ComparedWords)
	}
	names := speakerNamesFromVotes(alignment.Votes)
	for index, voice := range s.voices {
		if names[voice] != index {
			t.Fatalf("voice %d named %d (%v)", index, names[voice], names)
		}
	}
}

func TestAlignProtocolPlacesLinesSaidBeforeTheRecordingBeforeIt(t *testing.T) {
	s := newSyntheticSitting(t, 0.05)
	// The recording began with the 41st line: the forty before it were never heard.
	const missed = 40
	alignment := alignProtocol(s.protocol.Lines, s.segments[missed:])
	for i := 1; i < len(alignment.LineStarts); i++ {
		if alignment.LineStarts[i] <= alignment.LineStarts[i-1] {
			t.Fatalf("line %d starts at %d, not after line %d at %d", i, alignment.LineStarts[i], i-1, alignment.LineStarts[i-1])
		}
	}
	if alignment.LineStarts[missed-1] >= s.trueStart[missed] {
		t.Fatalf("line %d starts at %d, after the recording's first line at %d", missed-1, alignment.LineStarts[missed-1], s.trueStart[missed])
	}
	// Before the recording the usual pace stands in for the real one.
	unheard := float64(s.trueStart[missed] - s.trueStart[0])
	estimated := float64(s.trueStart[missed] - alignment.LineStarts[0])
	if estimated < unheard*0.8 || estimated > unheard*1.4 {
		t.Fatalf("the unheard lines span %.0f ms, estimated %.0f ms", unheard, estimated)
	}
	for i := missed; i < len(alignment.LineStarts); i++ {
		if diff := alignment.LineStarts[i] - s.trueStart[i]; diff < -2_000 || diff > 2_000 {
			t.Fatalf("line %d starts at %d, said at %d", i, alignment.LineStarts[i], s.trueStart[i])
		}
	}
}

func TestAlignProtocolNeedsMatchingText(t *testing.T) {
	s := newSyntheticSitting(t, 0)
	other := newSyntheticSitting(t, 0)
	for i := range other.segments {
		other.segments[i].Text = "ganz anderer text " + strings.Repeat("noch ", i%5)
	}
	if alignment := alignProtocol(s.protocol.Lines, other.segments); alignment.Anchors >= alignMinAnchors || alignment.LineStarts != nil {
		t.Fatalf("unrelated recording aligned: %d anchors", alignment.Anchors)
	}
}

func TestSpeakerNamesFromVotesNeedsAClearMajority(t *testing.T) {
	chair, member, quiet := uuid.New(), uuid.New(), uuid.New()
	names := speakerNamesFromVotes(map[uuid.UUID]map[int]int{
		chair:  {0: 20, 3: 18, 4: 15}, // several presidents share one recorded voice
		member: {1: 40, 2: 3},
		quiet:  {2: 3},
	})
	if _, ok := names[chair]; ok {
		t.Fatalf("names = %v, a mixed voice stays unnamed", names)
	}
	if names[member] != 1 || len(names) != 1 {
		t.Fatalf("names = %v", names)
	}
}

func TestProtocolTermAt(t *testing.T) {
	for at, want := range map[string]int{"2026-11-27": 21, "2025-03-25": 21, "2025-03-18": 20, "2019-01-01": 19, "2010-01-01": 0} {
		day, _ := time.Parse("2006-01-02", at)
		if got := protocolTermAt(day); got != want {
			t.Fatalf("%s: term %d, want %d", at, got, want)
		}
	}
}

func TestLinkSessionProtocolIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	s := newSyntheticSitting(t, 0.08)
	startedAt := time.Date(2026, 1, 15, 9, 0, 0, 0, protocolLocation)
	s.protocol.StartAt, s.protocol.EndAt = startedAt, startedAt.Add(4*time.Hour)
	estimateProtocolOffsets(s.protocol.Lines, s.protocol.StartAt, s.protocol.EndAt)
	// The protocol is "published": serve it from the cache instead of the network.
	protocolCache.Lock()
	protocolCache.protocols[protocolURL(21, 42)] = protocolCacheEntry{protocol: s.protocol, at: time.Now()}
	protocolCache.Unlock()
	t.Cleanup(func() {
		protocolCache.Lock()
		delete(protocolCache.protocols, protocolURL(21, 42))
		protocolCache.Unlock()
	})

	owner, orgID, sessionID, sourceID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO users (id, email, display_name) VALUES ($1, 'o@example.org', 'O')`, owner)
	exec(`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, orgID)
	exec(`INSERT INTO transcription_sessions (id, user_id, organization_id, title, status, started_at, ended_at) VALUES ($1, $2, $3, '42. Sitzung', 'completed', $4, now() - interval '1 hour')`, sessionID, owner, orgID, startedAt)
	exec(`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Bundestag', 'stream', 'stopped')`, sourceID, sessionID)
	exec(`INSERT INTO transcription_stream_sources (source_id, url_ciphertext, protocol, status, plan_key) VALUES ($1, '\x00'::bytea, 'https', 'stopped', 'bundestag-sitzung-42')`, sourceID)
	// Voice 1 was named by hand, voice 2 by the chair's announcement (wrongly), the
	// chair's voice not at all.
	exec(`INSERT INTO transcription_speakers (id, session_id, label, display_name, name_source) VALUES ($1, $4, 'Speaker 1', '', ''), ($2, $4, 'Speaker 2', 'Meine Kollegin', 'manual'), ($3, $4, 'Speaker 3', 'Bernd Mustermann', 'ai')`,
		s.voices[0], s.voices[1], s.voices[2], sessionID)
	for _, segment := range s.segments {
		exec(`INSERT INTO transcription_segments (session_id, source_id, speaker_id, text, start_offset_ms, end_offset_ms) VALUES ($1, $2, $3, $4, $5, $6)`,
			sessionID, sourceID, segment.SpeakerID, segment.Text, segment.StartMs, segment.EndMs)
	}

	a.runProtocolLinks(ctx)
	link, found, err := a.loadProtocolLink(ctx, sessionID)
	if err != nil || !found || link.Status != "linked" || link.Wahlperiode != 21 || link.Number != 42 || link.ProtocolSessionID == nil {
		t.Fatalf("link = %+v, %v, %v", link, found, err)
	}
	if link.WordErrorRate == nil || *link.WordErrorRate < 0.04 || *link.WordErrorRate > 0.12 || link.NamedSpeakers != 2 {
		t.Fatalf("link = %+v (wer %v)", link, link.WordErrorRate)
	}
	names := map[uuid.UUID]string{}
	rows, err := db.QueryContext(ctx, `SELECT id, display_name FROM transcription_speakers WHERE session_id = $1`, sessionID)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var id uuid.UUID
		var name string
		_ = rows.Scan(&id, &name)
		names[id] = name
	}
	rows.Close()
	if names[s.voices[0]] != "Julia Klöckner (Präsidentin)" || names[s.voices[1]] != "Meine Kollegin" || names[s.voices[2]] != "Bernd Muster (CDU/CSU)" {
		t.Fatalf("names = %v", names)
	}

	// The official text now runs on the recording's clock.
	var protocolStart time.Time
	var line60 int64
	if err := db.QueryRowContext(ctx, `SELECT started_at FROM transcription_sessions WHERE id = $1`, *link.ProtocolSessionID).Scan(&protocolStart); err != nil || !protocolStart.Equal(startedAt) {
		t.Fatalf("protocol start = %v, %v", protocolStart, err)
	}
	if err := db.QueryRowContext(ctx, `SELECT start_offset_ms FROM transcription_segments WHERE session_id = $1 ORDER BY start_offset_ms OFFSET 60 LIMIT 1`, *link.ProtocolSessionID).Scan(&line60); err != nil || math.Abs(float64(line60-s.trueStart[60])) > 2_000 {
		t.Fatalf("line 60 at %d, said at %d (%v)", line60, s.trueStart[60], err)
	}
	var topicStart int64
	if err := db.QueryRowContext(ctx, `SELECT started_offset_ms FROM transcription_topics WHERE session_id = $1 AND topic_key = 'top-2'`, *link.ProtocolSessionID).Scan(&topicStart); err != nil || math.Abs(float64(topicStart-s.trueStart[60])) > 2_000 {
		t.Fatalf("TOP 2 starts at %d (%v)", topicStart, err)
	}

	// An earlier link put the lines before the recording all at zero, where they came
	// back in any order. Linking again puts them back in the protocol's order.
	exec(`UPDATE transcription_segments SET start_offset_ms = 0, end_offset_ms = 500 WHERE session_id = $1 AND start_offset_ms < $2`, *link.ProtocolSessionID, s.trueStart[40])
	if _, err := a.linkSessionProtocol(ctx, sessionID); err != nil {
		t.Fatal(err)
	}
	texts, err := db.QueryContext(ctx, `SELECT text FROM transcription_segments WHERE session_id = $1 ORDER BY start_offset_ms, created_at`, *link.ProtocolSessionID)
	if err != nil {
		t.Fatal(err)
	}
	line := 0
	for texts.Next() {
		var text string
		_ = texts.Scan(&text)
		if text != s.protocol.Lines[line].Text {
			t.Fatalf("line %d reads %.40q, the protocol's %.40q", line, text, s.protocol.Lines[line].Text)
		}
		line++
	}
	texts.Close()

	// A linked sitting is not checked again; the imported protocol itself never is.
	var candidates int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_protocol_links`).Scan(&candidates); err != nil || candidates != 1 {
		t.Fatalf("links = %d, %v", candidates, err)
	}
	a.runProtocolLinks(ctx)
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_protocol_links`).Scan(&candidates); err != nil || candidates != 1 {
		t.Fatalf("links after a second pass = %d, %v", candidates, err)
	}
}
