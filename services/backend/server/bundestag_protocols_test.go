package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// A shortened protocol in the published format: opening, two agenda items with a
// speech, an interjection and a chair interruption, a recorded vote list, the close.
const protocolFixture = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE dbtplenarprotokoll SYSTEM "dbtplenarprotokoll.dtd">
<dbtplenarprotokoll wahlperiode="20" sitzung-nr="100" sitzung-datum="27.04.2023" sitzung-start-uhrzeit="9:00" sitzung-ende-uhrzeit="0:30">
  <vorspann><kopfdaten><plenarprotokoll-nummer>Plenarprotokoll 20/100</plenarprotokoll-nummer></kopfdaten></vorspann>
  <sitzungsverlauf>
    <sitzungsbeginn sitzung-start-uhrzeit="9:00">
      <name>Präsidentin Bärbel Bas:</name>
      <p klasse="J_1">Die Sitzung ist eröffnet.</p>
      <kommentar>(Beifall)</kommentar>
    </sitzungsbeginn>
    <tagesordnungspunkt top-id="Tagesordnungspunkt&#160;6">
      <p klasse="J">Ich rufe auf den Tagesordnungspunkt 6:</p>
      <p klasse="T_NaS">Erste Beratung des von der Bundesregierung eingebrachten Entwurfs eines Gesetzes</p>
      <p klasse="T_fett">Beschlussfassung über die</p>
      <p klasse="T_fett">– Weiterentwicklung der Fachkräfteeinwanderung</p>
      <p klasse="T_Drs">Drucksache 20/6500</p>
      <rede id="ID2010000100">
        <p klasse="redner"><redner id="999990119"><name><vorname>Nancy</vorname><nachname>Faeser</nachname><rolle><rolle_lang>Bundesministerin des Innern und für Heimat</rolle_lang><rolle_kurz>Bundesministerin BMI</rolle_kurz></rolle></name></redner>Nancy Faeser, Bundesministerin des Innern und für Heimat:</p>
        <p klasse="J_1">Deutschland ist ein Einwanderungsland.</p>
        <kommentar>(Beifall bei der SPD – Thorsten Frei [CDU/CSU]: So ein Blödsinn!)</kommentar>
        <name>Vizepräsidentin Petra Pau:</name>
        <p klasse="J">Frau Ministerin, gestatten Sie eine Zwischenfrage?</p>
        <p klasse="redner"><redner id="11004"><name><titel>Dr.</titel><vorname>Götz</vorname><nachname>Frömming</nachname><fraktion>AfD</fraktion></name></redner>Dr. Götz Frömming (AfD):</p>
        <p klasse="O">Wo sollen die denn herkommen?</p>
      </rede>
    </tagesordnungspunkt>
    <tagesordnungspunkt top-id="Zusatzpunkt 3 und 4">
      <name>Vizepräsidentin Petra Pau:</name>
      <p klasse="J">Ich rufe auf die Zusatzpunkte 3 und 4:</p>
      <p klasse="T_ZP_NaS">ZP 3 Erste Beratung zur Pflege</p>
      <p klasse="T_fett">Drucksache 20/6544</p>
      <p klasse="AL_Namen">Anna Beispiel</p>
      <p klasse="J">Der Antrag ist angenommen.</p>
    </tagesordnungspunkt>
    <sitzungsende sitzung-ende-uhrzeit="0:30">
      <p klasse="J">Die Sitzung ist geschlossen.</p>
    </sitzungsende>
  </sitzungsverlauf>
</dbtplenarprotokoll>`

func TestParsePlenaryProtocol(t *testing.T) {
	p, err := parsePlenaryProtocol([]byte(protocolFixture))
	if err != nil {
		t.Fatal(err)
	}
	if p.Wahlperiode != 20 || p.Number != 100 {
		t.Fatalf("term/number = %d/%d", p.Wahlperiode, p.Number)
	}
	wantStart := time.Date(2023, 4, 27, 9, 0, 0, 0, protocolLocation)
	if !p.StartAt.Equal(wantStart) || !p.EndAt.Equal(wantStart.Add(15*time.Hour+30*time.Minute)) {
		t.Fatalf("times = %v – %v (an end after midnight is on the next day)", p.StartAt, p.EndAt)
	}
	var names []string
	for _, s := range p.Speakers {
		names = append(names, s.displayName())
	}
	if got := strings.Join(names, "; "); got != "Bärbel Bas (Präsidentin); Nancy Faeser (Bundesministerin BMI); Petra Pau (Vizepräsidentin); Dr. Götz Frömming (AfD)" {
		t.Fatalf("speakers = %s", got)
	}
	if len(p.Items) != 2 {
		t.Fatalf("items = %+v", p.Items)
	}
	top, zp := p.Items[0], p.Items[1]
	if top.Key != "top-6" || top.Kind != "TOP" || top.Label != "TOP 6" || top.Title != "Beschlussfassung über die – Weiterentwicklung der Fachkräfteeinwanderung" || top.Speeches != 1 {
		t.Fatalf("TOP = %+v", top)
	}
	if zp.Key != "zp-3-und-4" || zp.Kind != "ZP" || len(zp.Numbers) != 2 || zp.Title != "Erste Beratung zur Pflege" {
		t.Fatalf("ZP = %+v (paper references are no title)", zp)
	}

	byText := map[string]protocolLine{}
	for _, line := range p.Lines {
		byText[line.Text] = line
		if strings.Contains(line.Text, "Anna Beispiel") {
			t.Fatalf("vote name lists are no speech: %q", line.Text)
		}
	}
	if line, ok := byText["Die Sitzung ist eröffnet. (Beifall)"]; !ok || line.Speaker != 0 || line.Item != -1 {
		t.Fatalf("opening = %+v, %v (applause joins the passage it interrupts)", line, ok)
	}
	if line := byText["Deutschland ist ein Einwanderungsland. (Beifall bei der SPD – Thorsten Frei [CDU/CSU]: So ein Blödsinn!)"]; line.Speaker != 1 || line.Item != 0 {
		t.Fatalf("speech = %+v", line)
	}
	if line := byText["Frau Ministerin, gestatten Sie eine Zwischenfrage?"]; line.Speaker != 2 {
		t.Fatalf("chair = %+v", line)
	}
	if line := byText["Wo sollen die denn herkommen?"]; line.Speaker != 3 {
		t.Fatalf("question = %+v", line)
	}
	if line := byText["Die Sitzung ist geschlossen."]; line.Item != -1 || line.Speaker != 2 {
		t.Fatalf("close = %+v", line)
	}

	// Offsets run without gaps and items span their own lines.
	for i := 1; i < len(p.Lines); i++ {
		if p.Lines[i].StartMs != p.Lines[i-1].EndMs || p.Lines[i].EndMs <= p.Lines[i].StartMs {
			t.Fatalf("line %d offsets %d-%d after %d", i, p.Lines[i].StartMs, p.Lines[i].EndMs, p.Lines[i-1].EndMs)
		}
	}
	start0, end0, _ := p.itemBounds(0)
	start1, end1, _ := p.itemBounds(1)
	if start0 <= 0 || end0 != start1 || end1 <= start1 {
		t.Fatalf("bounds = %d-%d, %d-%d", start0, end0, start1, end1)
	}
}

func TestParsePlenaryProtocolRejectsOtherDocuments(t *testing.T) {
	for _, doc := range []string{"", "<html><body>Not found</body></html>", `<dbtplenarprotokoll sitzung-datum="27.04.2023"><sitzungsverlauf/></dbtplenarprotokoll>`} {
		if _, err := parsePlenaryProtocol([]byte(doc)); err == nil {
			t.Fatalf("%q was accepted", doc)
		}
	}
}

func TestEstimateProtocolOffsetsKeepsPlausiblePace(t *testing.T) {
	start := time.Date(2023, 4, 27, 9, 0, 0, 0, protocolLocation)
	lines := []protocolLine{{Text: strings.Repeat("Wort ", 100)}, {Text: "Ja."}}
	// Ten hours for 101 words would be a word every six minutes; the pace is capped.
	end := estimateProtocolOffsets(lines, start, start.Add(10*time.Hour))
	if lines[0].EndMs != 100*protocolMaxMsPerWord || lines[1].EndMs-lines[1].StartMs != protocolMinLineMs {
		t.Fatalf("lines = %+v", lines)
	}
	if !end.Equal(start.Add(10 * time.Hour)) {
		t.Fatalf("end = %v, the published end stays", end)
	}
	// Without an end the default pace sets it.
	end = estimateProtocolOffsets(lines, start, time.Time{})
	if want := start.Add(time.Duration(lines[1].EndMs) * time.Millisecond); !end.Equal(want) {
		t.Fatalf("end = %v, want %v", end, want)
	}
}

func TestParseProtocolList(t *testing.T) {
	page := `<tr><td><div class="e-linkListItem">
<a href="https://www.bundestag.de/resource/blob/1238902/21113.xml" target="_blank" class="e-linkListItem__anchor">
<span>
Plenarprotokoll der 113. Sitzung von Freitag, dem 27. November 2026 </span>
<span role="img" aria-label="Download"></span></a></div></td></tr>
<tr><td><div class="e-linkListItem">
<a href="https://www.bundestag.de/resource/blob/1238760/21112.xml" class="e-linkListItem__anchor">
<span>
Plenarprotokoll der 112. Sitzung von Donnerstag, dem 26 . M&auml;rz 2026 </span></a></div></td></tr>
<tr><td><a href="https://www.bundestag.de/resource/blob/3/21110.xml"></a></td></tr>
<tr><td><a href="https://www.bundestag.de/resource/blob/2/21111.xml"><span>Plenarprotokoll der 110. Sitzung von Mittwoch, dem 25. März2026 </span></a></td></tr>
<tr><td><a href="https://www.bundestag.de/resource/blob/1/20214.xml"><span>Plenarprotokoll der 214. Sitzung von Dienstag, dem 18. März 2025 </span></a></td></tr>`
	got := parseProtocolList(page, 21)
	if len(got) != 4 || got[0].Number != 113 || got[0].Date != "2026-11-27" || got[1].Number != 112 || got[1].Date != "2026-03-26" {
		t.Fatalf("sittings = %+v (other terms are left out)", got)
	}
	if got[2].Number != 110 || got[2].Date != "" {
		t.Fatalf("sitting = %+v, a link without a title keeps no date of another", got[2])
	}
	if got[3].Number != 111 || got[3].URL != "https://www.bundestag.de/resource/blob/2/21111.xml" || got[3].Date != "2026-03-25" {
		t.Fatalf("sitting = %+v, the file names the sitting", got[3])
	}
}

func TestProtocolParams(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, tc := range []struct {
		term, sitting string
		ok            bool
	}{{"21", "113", true}, {"18", "1", false}, {"21", "0", false}, {"x", "1", false}, {"21", "1000", false}} {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Params = gin.Params{{Key: "wahlperiode", Value: tc.term}, {Key: "sitting", Value: tc.sitting}}
		if _, _, ok := protocolParams(c); ok != tc.ok {
			t.Fatalf("%s/%s ok = %v", tc.term, tc.sitting, ok)
		}
	}
}

func TestImportPlenaryProtocolIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	gin.SetMode(gin.TestMode)
	a := &App{DB: db}
	owner, other, orgID := uuid.New(), uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'o@example.org', 'O'), ($2, 'x@example.org', 'X')`, []any{owner, other}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')`, []any{orgID, owner, other}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}
	p, err := parsePlenaryProtocol([]byte(protocolFixture))
	if err != nil {
		t.Fatal(err)
	}
	sessionID, created, err := a.importPlenaryProtocol(ctx, owner, orgID, p)
	if err != nil || !created {
		t.Fatalf("import: %v, created %v", err, created)
	}
	again, created, err := a.importPlenaryProtocol(ctx, owner, orgID, p)
	if err != nil || created || again != sessionID {
		t.Fatalf("second import = %v, %v, %v; want the first session", again, created, err)
	}
	theirs, created, err := a.importPlenaryProtocol(ctx, other, orgID, p)
	if err != nil || !created || theirs == sessionID {
		t.Fatalf("another user's import = %v, %v, %v", theirs, created, err)
	}
	// Kept private, so the owner's library below holds only their own import.
	if _, err := db.ExecContext(ctx, `UPDATE transcription_sessions SET workspace_access = 'none' WHERE id = $1`, theirs); err != nil {
		t.Fatal(err)
	}
	var sessions int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_sessions WHERE user_id = $1`, owner).Scan(&sessions); err != nil || sessions != 1 {
		t.Fatalf("sessions = %d, %v (the duplicate rolled back)", sessions, err)
	}

	session, err := loadTranscriptionSession(ctx, db, sessionID)
	if err != nil {
		t.Fatal(err)
	}
	if session.Status != "completed" || session.Title != "100. Sitzung des Bundestages · 27.04.2023" || session.Language != "de" || session.SegmentCount != len(p.Lines) {
		t.Fatalf("session = %+v", session)
	}
	topics, err := loadTopics(ctx, db, sessionID)
	if err != nil || len(topics) != 2 {
		t.Fatalf("topics = %+v, %v", topics, err)
	}
	if topics[0].Label != "TOP 6" || topics[0].Status != "done" || topics[0].DetectedBy != "protocol" || !topics[0].Recorded || topics[1].Key != "zp-3-und-4" {
		t.Fatalf("topics = %+v", topics)
	}
	var named, unnamedLines int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_speakers WHERE session_id = $1 AND display_name <> '' AND name_source = 'manual'`, sessionID).Scan(&named); err != nil || named != len(p.Speakers) {
		t.Fatalf("named speakers = %d, %v", named, err)
	}
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1 AND speaker_id IS NULL`, sessionID).Scan(&unnamedLines); err != nil || unnamedLines != 0 {
		t.Fatalf("lines without speaker = %d, %v", unnamedLines, err)
	}
	// Imported items are not announced as freshly finished.
	if events := a.claimNotificationEvents(ctx); len(events) != 0 {
		t.Fatalf("events = %+v", events)
	}

	// The topic of an imported sitting gets its own transcript like a captured one.
	copyID, err := a.syncTopicTranscript(ctx, topics[0].ID, false)
	if err != nil {
		t.Fatal(err)
	}
	var copied int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1`, copyID).Scan(&copied); err != nil || copied == 0 {
		t.Fatalf("topic transcript lines = %d, %v", copied, err)
	}

	// The import endpoint answers with the existing session and its topics.
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/", nil)
	c.Params = gin.Params{{Key: "wahlperiode", Value: "20"}, {Key: "sitting", Value: "100"}}
	c.Set(middleware.PrincipalKey, middleware.Principal{UserID: owner})
	c.Set(middleware.OrgIDKey, orgID)
	a.importBundestagProtocol(c)
	var body struct {
		SessionID uuid.UUID               `json:"sessionId"`
		Created   bool                    `json:"created"`
		Topics    []importedProtocolTopic `json:"topics"`
	}
	if recorder.Code != http.StatusOK || json.Unmarshal(recorder.Body.Bytes(), &body) != nil || body.SessionID != sessionID || body.Created || len(body.Topics) != 2 {
		t.Fatalf("import response %d %s", recorder.Code, recorder.Body.String())
	}

	// The live library lists the sitting with the livestreams.
	recorder = httptest.NewRecorder()
	c, _ = gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodGet, "/?source=streams", nil)
	c.Set(middleware.PrincipalKey, middleware.Principal{UserID: owner})
	c.Set(middleware.OrgIDKey, orgID)
	a.listLiveTranscriptionLibrary(c)
	if recorder.Code != http.StatusOK || !strings.Contains(recorder.Body.String(), sessionID.String()) || !strings.Contains(recorder.Body.String(), `"sourceKind":"protocol"`) {
		t.Fatalf("library %d %s", recorder.Code, recorder.Body.String())
	}
	libraryWith := func(params string) (page struct {
		Items  []videoTranscriptionLibraryItem `json:"items"`
		Total  int                             `json:"total"`
		Counts map[string]int                  `json:"counts"`
	}) {
		t.Helper()
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodGet, "/"+params, nil)
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: owner})
		c.Set(middleware.OrgIDKey, orgID)
		a.listLiveTranscriptionLibrary(c)
		if recorder.Code != http.StatusOK || json.Unmarshal(recorder.Body.Bytes(), &page) != nil {
			t.Fatalf("library %d %s", recorder.Code, recorder.Body.String())
		}
		return page
	}
	library := func(query string) (page struct {
		Items  []videoTranscriptionLibraryItem `json:"items"`
		Total  int                             `json:"total"`
		Counts map[string]int                  `json:"counts"`
	}) {
		t.Helper()
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodGet, "/?query="+query, nil)
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: owner})
		c.Set(middleware.OrgIDKey, orgID)
		a.listLiveTranscriptionLibrary(c)
		if recorder.Code != http.StatusOK || json.Unmarshal(recorder.Body.Bytes(), &page) != nil {
			t.Fatalf("library %d %s", recorder.Code, recorder.Body.String())
		}
		return page
	}
	// The topic's transcript sits inside its sitting and is not counted beside it.
	nested := library("")
	if nested.Total != 1 || nested.Counts["streams"] != 1 || len(nested.Items) != 1 || nested.Items[0].ID != sessionID || len(nested.Items[0].Children) != 1 {
		t.Fatalf("nested library = %+v", nested)
	}
	child := nested.Items[0].Children[0]
	if child.ID != copyID || child.TopicLabel != "TOP 6" || child.ParentID == nil || *child.ParentID != sessionID || child.ParentTitle != "100. Sitzung des Bundestages · 27.04.2023" {
		t.Fatalf("child = %+v", child)
	}
	if bundestag := libraryWith("?source=bundestag"); bundestag.Total != 1 || bundestag.Items[0].ID != sessionID {
		t.Fatalf("bundestag library = %+v", bundestag)
	}
	// A search lists matches flat; the topic's transcript names its sitting.
	flat := library("Sitzung")
	if flat.Total != 2 || len(flat.Items) != 2 {
		t.Fatalf("flat library = %+v", flat)
	}
	// Sittings and their topics' transcripts are Bundestag sessions; while the module
	// is on they leave the live library for the Bundestag's own page.
	for _, id := range []uuid.UUID{sessionID, copyID} {
		if session, err := loadTranscriptionSession(ctx, db, id); err != nil || !session.Bundestag {
			t.Fatalf("session %s is no Bundestag session (%v)", id, err)
		}
	}
	if _, err := db.ExecContext(ctx, `UPDATE platform_settings SET bundestag_enabled = TRUE WHERE id = TRUE`); err != nil {
		t.Fatal(err)
	}
	if apart := library(""); apart.Total != 0 || apart.Counts["bundestag"] != 1 || apart.Counts["streams"] != 0 {
		t.Fatalf("live library with the module on = %+v", apart)
	}
	if own := libraryWith("?source=bundestag"); own.Total != 1 || len(own.Items[0].Children) != 1 {
		t.Fatalf("bundestag library = %+v", own)
	}
	if _, err := db.ExecContext(ctx, `UPDATE platform_settings SET bundestag_enabled = FALSE WHERE id = TRUE`); err != nil {
		t.Fatal(err)
	}
	// Without its sitting the topic's transcript stands alone.
	if _, err := db.ExecContext(ctx, `UPDATE transcription_sessions SET archived_at = now() WHERE id = $1`, sessionID); err != nil {
		t.Fatal(err)
	}
	if alone := library(""); alone.Total != 1 || alone.Items[0].ID != copyID || alone.Items[0].ParentID == nil {
		t.Fatalf("library without the sitting = %+v", alone)
	}
}

func TestProtocolSearchTerms(t *testing.T) {
	got := protocolSearchTerms("  Fachkräfte  Faeser ", []string{"Digitale Infrastruktur", " "})
	if len(got) != 2 || strings.Join(got[0], "|") != "fachkraefte|faeser" || strings.Join(got[1], "|") != "digitale infrastruktur" {
		t.Fatalf("terms = %q", got)
	}
	if escapeLike(`100%_\`) != `100\%\_\\` {
		t.Fatalf("escape = %q", escapeLike(`100%_\`))
	}
}

func TestProtocolSearchIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	a := &App{DB: db}
	owner, orgID := uuid.New(), uuid.New()
	for _, q := range []string{
		`INSERT INTO users (id, email, display_name) VALUES ('` + owner.String() + `', 'o@example.org', 'O')`,
		`INSERT INTO organizations (id, name, slug) VALUES ('` + orgID.String() + `', 'Lab', 'lab')`,
	} {
		if _, err := db.ExecContext(ctx, q); err != nil {
			t.Fatal(err)
		}
	}
	p, err := parsePlenaryProtocol([]byte(protocolFixture))
	if err != nil {
		t.Fatal(err)
	}
	if err := a.indexPlenaryProtocol(ctx, p); err != nil {
		t.Fatal(err)
	}
	// Indexing again replaces the items instead of adding them twice.
	if err := a.indexPlenaryProtocol(ctx, p); err != nil {
		t.Fatal(err)
	}
	search := func(query string, keywords ...string) []protocolSearchHit {
		t.Helper()
		hits, err := a.searchProtocolItems(ctx, owner, orgID, protocolSearchTerms(query, keywords), 10)
		if err != nil {
			t.Fatal(err)
		}
		return hits
	}
	if hits := search("fachkraefteeinwanderung"); len(hits) != 1 || hits[0].Key != "top-6" || hits[0].Date != "2023-04-27" || hits[0].SessionID != nil {
		t.Fatalf("hits = %+v", hits)
	}
	// Speakers are searchable, the chair is not one of them.
	if hits := search("Frömming"); len(hits) != 1 || strings.Join(hits[0].Speakers, ";") != "Nancy Faeser (Bundesministerin BMI);Dr. Götz Frömming (AfD)" {
		t.Fatalf("hits = %+v", hits)
	}
	if hits := search("Petra Pau"); len(hits) != 0 {
		t.Fatalf("the chair matched: %+v", hits)
	}
	if hits := search("Faeser pflege"); len(hits) != 0 {
		t.Fatalf("all words must match one item: %+v", hits)
	}
	if hits := search("", "Pflege", "Nichtvorhanden"); len(hits) != 1 || hits[0].Key != "zp-3-und-4" {
		t.Fatalf("keyword hits = %+v", hits)
	}
	sessionID, _, err := a.importPlenaryProtocol(ctx, owner, orgID, p)
	if err != nil {
		t.Fatal(err)
	}
	if hits := search("pflege"); len(hits) != 1 || hits[0].SessionID == nil || *hits[0].SessionID != sessionID {
		t.Fatalf("an imported sitting is marked: %+v", hits)
	}
}

func TestProtocolItemLabels(t *testing.T) {
	for id, want := range map[string]string{
		"Tagesordnungspunkt\u00a06": "TOP|TOP 6",
		"Zusatzpunkt 3 und 4":       "ZP|ZP 3 und 4",
		"Einzelplan 04":             "EPL|EPL 04",
		"Einzelplan":                "EPL|EPL",
		"Zur Geschäftsordnung":      "|Zur Geschäftsordnung",
	} {
		item := protocolItemFor(id)
		if got := item.Kind + "|" + item.Label; got != want {
			t.Fatalf("%q = %q, want %q", id, got, want)
		}
	}
	for raw, want := range map[string]string{
		"II Zweite und dritte Beratung":        "Zweite und dritte Beratung",
		"hier: Einzelplan 04 Bundeskanzleramt": "Einzelplan 04 Bundeskanzleramt",
		"ZP 3 Erste Beratung":                  "Erste Beratung",
		"a) Beratung des Antrags":              "Beratung des Antrags",
		"Innere Sicherheit stärken":            "Innere Sicherheit stärken",
	} {
		if got := protocolTitleLead.ReplaceAllString(raw, ""); got != want {
			t.Fatalf("%q = %q, want %q", raw, got, want)
		}
	}
}

func TestBundestagFeatureIsOptInIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	gin.SetMode(gin.TestMode)
	a := &App{DB: db}
	// A fresh installation has the Bundestag features off.
	if a.platformCapabilityEnabled(ctx, "bundestag") {
		t.Fatal("the Bundestag features are on by default")
	}
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodGet, "/", nil)
	if a.featureEnabled(c, "bundestag") || recorder.Code != http.StatusServiceUnavailable || !strings.Contains(recorder.Body.String(), "not enabled on this platform") {
		t.Fatalf("disabled feature answered %d %s", recorder.Code, recorder.Body.String())
	}
	// Nothing is fetched while they are off: the index stays empty.
	protocolIndexLast.Lock()
	protocolIndexLast.at = time.Time{}
	protocolIndexLast.Unlock()
	a.runProtocolIndexSoon()
	for protocolIndexRunning.Load() {
		time.Sleep(10 * time.Millisecond)
	}
	var indexed int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM bundestag_protocol_index`).Scan(&indexed); err != nil || indexed != 0 {
		t.Fatalf("indexed %d protocols while disabled (%v)", indexed, err)
	}
	if _, err := db.ExecContext(ctx, `UPDATE platform_settings SET bundestag_enabled = TRUE WHERE id = TRUE`); err != nil {
		t.Fatal(err)
	}
	if !a.platformCapabilityEnabled(ctx, "bundestag") {
		t.Fatal("the switch does not turn the features on")
	}
	settings, err := a.readPlatformSettings(c)
	if err != nil || !settings.BundestagEnabled {
		t.Fatalf("settings = %+v, %v", settings, err)
	}
}

func TestUpcomingSittings(t *testing.T) {
	at := func(day, hour int) time.Time { return time.Date(2026, 12, day, hour, 0, 0, 0, time.UTC) }
	items := []planItem{
		{SessionNo: 115, Key: "a", StartAt: at(3, 9), EndAt: at(3, 10)},
		{SessionNo: 114, Key: "b", StartAt: at(2, 13), EndAt: at(2, 14)},
		{SessionNo: 115, Key: "c", StartAt: at(3, 10), EndAt: at(3, 12)},
		{SessionNo: 113, Key: "d", StartAt: at(1, 9), EndAt: at(1, 11)},
	}
	got := upcomingSittings(items, at(2, 13).Add(30*time.Minute))
	if len(got) != 2 || got[0].Number != 114 || got[1].Number != 115 || len(got[1].Items) != 2 || !got[1].EndAt.Equal(at(3, 12)) {
		t.Fatalf("upcoming = %+v (a running sitting stays, a past one goes)", got)
	}
}
