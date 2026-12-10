//go:build integration

package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/config"
	"justai-backend/database"
	"justai-backend/middleware"
)

// A live TV capture keeps still images with its recording; the name caption
// analysis reads them instead of an uploaded video and names the voice.
func TestLiveFrameCaptionPipelineIntegration(t *testing.T) {
	dsn := os.Getenv("JUSTAI_CAPTION_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("dedicated caption test database is not configured")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	db, err := database.Open(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = database.RunMigrations(ctx, db); err != nil {
		t.Fatal(err)
	}
	var requests atomic.Int32
	vision := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		w.Header().Set("Content-Type", "text/event-stream")
		chunk, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{"delta": map[string]any{"content": `{"name":"Katalin Gennburg","caption":"Katalin Gennburg, Die Linke","confidence":0.99}`}}}})
		w.Write([]byte("data: " + string(chunk) + "\n\ndata: [DONE]\n\n"))
	}))
	defer vision.Close()

	user, org, session, source, endpoint, speaker := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	execute := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	execute(`INSERT INTO users(id,email,display_name) VALUES($1,$2,'Live caption test')`, user, user.String()+"@test.invalid")
	execute(`INSERT INTO organizations(id,name,slug) VALUES($1,'Live caption test',$2)`, org, org.String())
	defer db.ExecContext(context.Background(), `DELETE FROM users WHERE id=$1`, user)
	defer db.ExecContext(context.Background(), `DELETE FROM organizations WHERE id=$1`, org)
	execute(`INSERT INTO endpoint_settings(id,scope_type,provider_type,name,base_url,chat_model,vision_model,capabilities) VALUES($1,'global','openai-compatible','Live caption test',$2,'test','test','{"vision":true,"chat":true}')`, endpoint, vision.URL)
	defer db.ExecContext(context.Background(), `DELETE FROM endpoint_settings WHERE id=$1`, endpoint)
	execute(`INSERT INTO organization_members(organization_id,user_id,role) VALUES($1,$2,'owner')`, org, user)
	execute(`INSERT INTO transcription_sessions(id,user_id,organization_id,title,status) VALUES($1,$2,$3,'Live caption test','completed')`, session, user, org)
	execute(`INSERT INTO transcription_sources (id, session_id, name, kind, status) VALUES ($1, $2, 'Bundestag', 'stream', 'stopped')`, source, session)
	execute(`INSERT INTO transcription_speakers(id,session_id,label) VALUES($1,$2,'Source 1 · SPEAKER_00')`, speaker, session)
	for _, start := range []int64{0, 30000} {
		execute(`INSERT INTO transcription_segments(session_id,source_id,speaker_id,text,start_offset_ms,end_offset_ms) VALUES($1,$2,$3,'Test speech',$4,$5)`, session, source, speaker, start, start+20000)
	}

	a := New(config.Config{AllowPrivate: true, EncryptionKey: []byte("live-caption-test-key-32-bytes!!"), Transcription: config.TranscriptionConfig{
		StorageDriver: "local", LocalStoragePath: t.TempDir(), AudioRetentionDays: 1,
	}}, db)
	newContext := func(method, body string, params ...gin.Param) (*gin.Context, *httptest.ResponseRecorder) {
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(method, "/", strings.NewReader(body))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Params = append(gin.Params{{Key: "id", Value: session.String()}}, params...)
		c.Set(middleware.PrincipalKey, middleware.Principal{UserID: user})
		c.Set(middleware.OrgIDKey, org)
		return c, recorder
	}
	requestBody := fmt.Sprintf(`{"endpointId":%q,"frameBudget":12,"autoApply":true}`, endpoint.String())

	// Without images there is nothing to read.
	c, recorder := newContext("POST", requestBody)
	a.createSpeakerCaptionRun(c)
	if recorder.Code != 400 {
		t.Fatalf("analysis without images: %d %s", recorder.Code, recorder.Body.String())
	}

	recording, err := a.Live.startRecording(ctx, session, source, "audio/wav")
	if err != nil {
		t.Fatal(err)
	}
	picture := image.NewRGBA(image.Rect(0, 0, 640, 360))
	for y := 180; y < 360; y++ {
		for x := range 640 {
			picture.Set(x, y, color.White)
		}
	}
	var still bytes.Buffer
	if err := jpeg.Encode(&still, picture, nil); err != nil {
		t.Fatal(err)
	}
	for offset := int64(0); offset <= 55_000; offset += 5_000 {
		if err := a.Live.storeRecordingFrame(ctx, recording.ID, session, offset, still.Bytes()); err != nil {
			t.Fatal(err)
		}
	}
	// Storing a moment twice is harmless.
	if err := a.Live.storeRecordingFrame(ctx, recording.ID, session, 5_000, still.Bytes()); err != nil {
		t.Fatal(err)
	}
	data, err := a.Live.liveFrameAt(ctx, session, 6_200, 0, 20_000)
	if err != nil || !bytes.Equal(data, still.Bytes()) {
		t.Fatalf("nearest image: %v", err)
	}
	if _, err := a.Live.liveFrameAt(ctx, session, 24_000, 21_000, 23_000); err != errNoLiveFrame {
		t.Fatalf("image outside the turn must not be used, got %v", err)
	}

	// Speaker separation still running: wait.
	execute(`INSERT INTO transcription_live_processing(session_id,status,stage,diarization_status) VALUES($1,'processing','diarization','processing')`, session)
	c, recorder = newContext("POST", requestBody)
	a.createSpeakerCaptionRun(c)
	if recorder.Code != 400 {
		t.Fatalf("analysis during speaker separation: %d %s", recorder.Code, recorder.Body.String())
	}
	execute(`UPDATE transcription_live_processing SET status='completed',stage='completed',diarization_status='completed' WHERE session_id=$1`, session)

	// Automatic start after speaker separation: queued once, even when called again.
	if err := a.Live.queueLiveCaptionRun(ctx, session); err != nil {
		t.Fatal("without settings:", err)
	}
	execute(`UPDATE transcription_sessions SET caption_options=$2 WHERE id=$1`, session, fmt.Sprintf(`{"endpointId":%q,"model":"test","frameBudget":12,"autoApply":true}`, endpoint))
	for range 2 {
		if err := a.Live.queueLiveCaptionRun(ctx, session); err != nil {
			t.Fatal(err)
		}
	}
	var queued int
	var linked uuid.NullUUID
	if err := db.QueryRowContext(ctx, `SELECT count(*), (SELECT caption_run_id FROM transcription_live_processing WHERE session_id=$1) FROM transcription_speaker_caption_runs WHERE session_id=$1 AND upload_id IS NULL`, session).Scan(&queued, &linked); err != nil {
		t.Fatal(err)
	}
	if queued != 1 || !linked.Valid {
		t.Fatalf("automatic analysis queued %d times, linked %v", queued, linked)
	}
	// The rest of the test starts its own analysis.
	execute(`UPDATE transcription_speaker_caption_runs SET status='cancelled' WHERE id=$1`, linked.UUID)

	snapshot, err := a.transcriptionSnapshot(ctx, session)
	if err != nil {
		t.Fatal(err)
	}
	if snapshot["liveFrames"] != true {
		t.Fatalf("snapshot must offer live images, got %v", snapshot["liveFrames"])
	}

	// Agenda items get their own transcripts, copied from the sitting with a
	// timeline starting at the item. They read the sitting's images.
	itemA, itemB := uuid.New(), uuid.New()
	execute(`INSERT INTO transcription_topics (id, session_id, source_id, topic_key, sort_order, kind, label, title, status, started_offset_ms, ended_offset_ms, detected_by) VALUES
		($1, $3, $4, 'a', 0, 'TOP', 'TOP 1', 'Erster Punkt', 'done', 0, 25000, 'announcement'),
		($2, $3, $4, 'b', 1, 'TOP', 'TOP 2', 'Zweiter Punkt', 'done', 25000, 55000, 'announcement')`, itemA, itemB, session, source)
	copyA, err := a.syncTopicTranscript(ctx, itemA, false)
	if err != nil {
		t.Fatal(err)
	}
	copyB, err := a.syncTopicTranscript(ctx, itemB, false)
	if err != nil {
		t.Fatal(err)
	}
	if yes, err := sessionHasLiveFrames(ctx, db, copyB); err != nil || !yes {
		t.Fatalf("an item's transcript must read the sitting's images: %v %v", yes, err)
	}
	// 6 s into item B is 31 s into the sitting; its turn there starts at 5 s (30 s).
	if _, err := a.Live.liveFrameAt(ctx, copyB, 6_000, 5_000, 20_000); err != nil {
		t.Fatalf("image of an item: %v", err)
	}
	if _, err := a.Live.liveFrameAt(ctx, copyA, 27_000, 0, 0); err != errNoLiveFrame {
		t.Fatalf("an item must not read images after its end, got %v", err)
	}
	// Somebody works on item B: it is no longer rebuilt, but still gets missing names.
	execute(`UPDATE transcription_segments SET edited_text='Bearbeitet', updated_at=now()+interval '1 second' WHERE session_id=$1`, copyB)

	c, recorder = newContext("POST", requestBody)
	a.createSpeakerCaptionRun(c)
	if recorder.Code != 202 {
		t.Fatalf("create API: %d %s", recorder.Code, recorder.Body.String())
	}
	var created struct {
		Run speakerCaptionRun `json:"run"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.Run.UploadID.Valid || !strings.Contains(recorder.Body.String(), `"uploadId":null`) {
		t.Fatalf("live analysis must not reference a video: %s", recorder.Body.String())
	}
	run, token, err := a.claimSpeakerCaptionRun(ctx)
	if err != nil || run.ID != created.Run.ID {
		t.Fatalf("claim: %+v %v", run, err)
	}
	if err = a.runSpeakerCaptionAnalysis(ctx, &run, token); err != nil {
		t.Fatal(err)
	}
	var name, status string
	if err = db.QueryRowContext(ctx, `SELECT display_name FROM transcription_speakers WHERE id=$1`, speaker).Scan(&name); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRowContext(ctx, `SELECT status FROM transcription_speaker_caption_runs WHERE id=$1`, run.ID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if name != "Katalin Gennburg" || status != "completed" || requests.Load() == 0 {
		t.Fatalf("pipeline result: %q %s, %d model requests", name, status, requests.Load())
	}
	for item, copyID := range map[string]uuid.UUID{"untouched": copyA, "edited": copyB} {
		var named int
		if err := db.QueryRowContext(ctx, `SELECT count(*) FROM transcription_speakers WHERE session_id=$1 AND display_name='Katalin Gennburg'`, copyID).Scan(&named); err != nil {
			t.Fatal(err)
		}
		if named != 1 {
			t.Fatalf("%s item transcript did not receive the name", item)
		}
	}
	var edited string
	if err := db.QueryRowContext(ctx, `SELECT edited_text FROM transcription_segments WHERE session_id=$1 LIMIT 1`, copyB).Scan(&edited); err != nil || edited != "Bearbeitet" {
		t.Fatalf("edited item transcript was rebuilt: %q %v", edited, err)
	}
	c, recorder = newContext("GET", "", gin.Param{Key: "runId", Value: run.ID.String()}, gin.Param{Key: "frameIndex", Value: "0"})
	a.speakerCaptionImage(c)
	if recorder.Code != 200 || recorder.Header().Get("Content-Type") != "image/jpeg" || !bytes.HasPrefix(recorder.Body.Bytes(), []byte{0xff, 0xd8}) {
		t.Fatalf("evidence API: %d %s", recorder.Code, recorder.Body.String())
	}

	// Images go with their recording.
	if err := a.Live.deleteRecording(ctx, recording.ID); err != nil {
		t.Fatal(err)
	}
	if yes, err := sessionHasLiveFrames(ctx, db, session); err != nil || yes {
		t.Fatalf("images outlived their recording: %v %v", yes, err)
	}
}
