package server

import (
	"context"
	"encoding/xml"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"justai-backend/config"
)

// fakeBucket is an S3 bucket that lists two objects per page.
type fakeBucket struct {
	mu      sync.Mutex
	objects map[string]time.Time
	uploads map[string]time.Time // multipart uploads by key
}

func (b *fakeBucket) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	b.mu.Lock()
	defer b.mu.Unlock()
	key := strings.TrimPrefix(strings.TrimPrefix(r.URL.Path, "/media"), "/")
	query := r.URL.Query()
	type object struct {
		Key          string
		Size         int64
		LastModified time.Time
	}
	type upload struct {
		Key       string
		UploadId  string
		Initiated time.Time
	}
	switch {
	case r.Method == http.MethodGet && query.Has("uploads"):
		var result struct {
			XMLName xml.Name `xml:"ListMultipartUploadsResult"`
			Upload  []upload
		}
		for key, at := range b.uploads {
			result.Upload = append(result.Upload, upload{key, "u1", at})
		}
		_ = xml.NewEncoder(w).Encode(result)
	case r.Method == http.MethodGet && key == "":
		var keys []string
		for key := range b.objects {
			if strings.HasPrefix(key, query.Get("prefix")) && key > query.Get("continuation-token") {
				keys = append(keys, key)
			}
		}
		slices.Sort(keys)
		result := struct {
			XMLName               xml.Name `xml:"ListBucketResult"`
			IsTruncated           bool
			NextContinuationToken string
			Contents              []object
		}{IsTruncated: len(keys) > 2}
		keys = keys[:min(len(keys), 2)]
		if result.IsTruncated {
			result.NextContinuationToken = keys[1]
		}
		for _, key := range keys {
			result.Contents = append(result.Contents, object{key, 100, b.objects[key]})
		}
		_ = xml.NewEncoder(w).Encode(result)
	case r.Method == http.MethodDelete && query.Has("uploadId"):
		delete(b.uploads, key)
	case r.Method == http.MethodDelete:
		delete(b.objects, key)
	default:
		http.Error(w, "unexpected "+r.Method+strconv.Quote(key), http.StatusBadRequest)
	}
}

func (b *fakeBucket) keys() []string {
	b.mu.Lock()
	defer b.mu.Unlock()
	keys := []string{}
	for key := range b.objects {
		keys = append(keys, key)
	}
	slices.Sort(keys)
	return keys
}

func TestClassifyStorageKeyOnlyRecognisesOwnFiles(t *testing.T) {
	id, other := uuid.NewString(), uuid.NewString()
	for _, test := range []struct{ driver, key, kind, unit string }{
		{"s3", "transcription/" + id + "/part-00000000", storageKindRecording, "transcription/" + id},
		{"s3", "transcription-video/" + id + "/" + other, storageKindVideo, "transcription-video/" + id + "/" + other},
		{"s3", "transcription-processing/" + id + "/a.wav", storageKindProcessing, "transcription-processing/" + id + "/a.wav"},
		{"s3", "transcription/readme.txt", storageKindOther, "transcription/readme.txt"},
		{"s3", "transcription/notes/a", storageKindOther, "transcription/notes/a"},
		{"s3", "photos/" + id + "/a.jpg", storageKindOther, "photos/" + id + "/a.jpg"},
		{"s3", id + "/part-00000000.enc", storageKindOther, id + "/part-00000000.enc"},
		{"local", id + "/part-00000000.enc", storageKindRecording, id},
		{"local", id + ".enc", storageKindRecording, id + ".enc"},
		{"local", "database.sqlite", storageKindOther, "database.sqlite"},
	} {
		if kind, unit := classifyStorageKey(test.driver, test.key); kind != test.kind || unit != test.unit {
			t.Errorf("classifyStorageKey(%q, %q) = %q, %q", test.driver, test.key, kind, unit)
		}
	}
}

func TestStorageCleanupRemovesOnlyOldFilesWithoutRow(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	db, databaseURL := scalingTestDatabase(t, ctx)
	manager := scalingReplica(db, databaseURL)
	a := manager.app
	sessionID, sourceID := insertScalingStreamSource(t, ctx, db)
	old, recent := time.Now().Add(-48*time.Hour), time.Now().Add(-time.Hour)
	kept, gone, fresh := uuid.NewString(), uuid.NewString(), uuid.NewString()
	keptVideo := "transcription-video/" + sessionID.String() + "/" + uuid.NewString()
	goneVideo := "transcription-video/" + uuid.NewString() + "/" + uuid.NewString()
	goneUpload := "transcription-video/" + uuid.NewString() + "/" + uuid.NewString()
	bucket := &fakeBucket{
		objects: map[string]time.Time{
			"transcription/" + kept + "/part-00000000":       old,
			"transcription/" + gone + "/part-00000000":       old,
			"transcription/" + gone + "/part-00000001":       old,
			"transcription/" + gone + "/part-00000002":       old,
			"transcription/" + fresh + "/part-00000000":      recent,
			"transcription-processing/" + kept + "/turn.wav": old,
			keptVideo:         old,
			goneVideo:         old,
			"other-app/x.bin": old,
		},
		uploads: map[string]time.Time{goneUpload: old, keptVideo: old},
	}
	server := httptest.NewServer(bucket)
	defer server.Close()
	root := t.TempDir()
	a.Config.Transcription = config.TranscriptionConfig{LocalStoragePath: root, S3Endpoint: server.URL, S3Region: "us-east-1", S3Bucket: "media", S3AccessKey: "a", S3SecretKey: "s"}
	manager.Config = a.Config
	keptLocal, goneLocal := uuid.NewString(), uuid.NewString()
	for _, id := range []string{keptLocal, goneLocal} {
		path := filepath.Join(root, id, "part-00000000.enc")
		if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte("audio"), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := os.Chtimes(path, old, old); err != nil {
			t.Fatal(err)
		}
	}
	for driver, key := range map[string]string{"s3": "transcription/" + kept, "local": keptLocal} {
		if _, err := db.ExecContext(ctx, `INSERT INTO transcription_recordings (session_id, source_id, mime_type, storage_driver, storage_key, wrapped_key, expires_at) VALUES ($1, $2, 'audio/wav', $3, $4, 'w', now() + interval '1 day')`, sessionID, sourceID, driver, key); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO transcription_video_uploads (session_id, storage_driver, storage_key, multipart_upload_id, file_name, mime_type, expected_bytes, part_size, part_count, status) VALUES ($1, 's3', $2, 'u1', 'a.mp4', 'video/mp4', 1, 5242880, 1, 'uploading')`, sessionID, keptVideo); err != nil {
		t.Fatal(err)
	}

	run := func(status string, clean bool) storageUsageState {
		t.Helper()
		claimed, err := a.claimStorageJob(ctx, status, false)
		if err != nil || !claimed {
			t.Fatalf("claim = %v, %v", claimed, err)
		}
		if again, _ := a.claimStorageJob(ctx, status, false); again {
			t.Fatal("two storage jobs may run at once")
		}
		a.runStorageJob(ctx, clean)
		state, err := a.loadStorageUsage(ctx)
		if err != nil || state.Status != "idle" || state.Error != "" || state.Report == nil {
			t.Fatalf("state = %+v, %v", state, err)
		}
		return state
	}
	before := bucket.keys()
	state := run("scanning", false)
	// Recording (3 parts), video, processing file, unfinished upload, local recording.
	if total := state.Report.OrphanTotal; total.Items != 5 || total.Files != 6 || total.Bytes != 505 {
		t.Fatalf("orphans = %+v", total)
	}
	if state.Report.Recent.Items != 1 || len(state.Report.Workspaces) != 1 || state.Report.Workspaces[0].Bytes != 205 {
		t.Fatalf("report = %+v", state.Report)
	}
	if state.Report.Database.Bytes == 0 || len(state.Report.Database.Areas) == 0 {
		t.Fatalf("database = %+v", state.Report.Database)
	}
	if !slices.Equal(before, bucket.keys()) {
		t.Fatal("a scan removed files")
	}
	if items := a.storageAttention(ctx); len(items) != 1 {
		t.Fatalf("attention = %+v", items)
	}

	state = run("cleaning", true)
	if done := state.LastCleanup; done == nil || done.Items != 5 || done.Failed != 0 {
		t.Fatalf("cleanup = %+v", done)
	}
	if state.Report.OrphanTotal.Items != 0 || len(a.storageAttention(ctx)) != 0 {
		t.Fatalf("orphans left = %+v", state.Report.OrphanTotal)
	}
	want := []string{"transcription/" + kept + "/part-00000000", "transcription/" + fresh + "/part-00000000", keptVideo, "other-app/x.bin"}
	slices.Sort(want)
	if got := bucket.keys(); !slices.Equal(got, want) {
		t.Fatalf("kept files = %v, want %v", got, want)
	}
	if len(bucket.uploads) != 1 {
		t.Fatalf("unfinished uploads = %v", bucket.uploads)
	}
	if _, err := os.Stat(filepath.Join(root, keptLocal)); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(root, goneLocal)); !os.IsNotExist(err) {
		t.Fatalf("orphaned local recording still exists: %v", err)
	}
	if due, _ := a.claimStorageJob(ctx, "scanning", true); due {
		t.Fatal("the daily scan is due right after another one")
	}

	// A store that cannot be listed must never have files judged by a partial listing.
	bucket.objects[goneVideo] = old
	server.Close()
	state = run("cleaning", true)
	if state.LastCleanup.Items != 0 || !state.Report.Stores[1].Failed {
		t.Fatalf("cleanup of an unreachable store = %+v", state)
	}
}
