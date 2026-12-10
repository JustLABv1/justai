package server

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"sync"
	"testing"

	"justai-backend/config"
)

// fakeMultipartS3 accepts single PUTs and multipart uploads, rejecting any request
// body above limit the way a proxy in front of S3 does (413).
type fakeMultipartS3 struct {
	t       *testing.T
	limit   int64
	mu      sync.Mutex
	parts   map[int][]byte
	single  []byte
	done    bool
	aborted bool
	failAt  int
}

func (f *fakeMultipartS3) ServeHTTP(response http.ResponseWriter, request *http.Request) {
	if request.ContentLength > f.limit {
		http.Error(response, "Request Entity Too Large", http.StatusRequestEntityTooLarge)
		return
	}
	body, _ := io.ReadAll(request.Body)
	query := request.URL.Query()
	f.mu.Lock()
	defer f.mu.Unlock()
	switch {
	case request.Method == http.MethodPost && query.Has("uploads"):
		_, _ = response.Write([]byte(`<InitiateMultipartUploadResult><UploadId>up-1</UploadId></InitiateMultipartUploadResult>`))
	case request.Method == http.MethodPut && query.Get("uploadId") == "up-1":
		number, _ := strconv.Atoi(query.Get("partNumber"))
		if number == f.failAt {
			http.Error(response, "broken", http.StatusInternalServerError)
			return
		}
		f.parts[number] = body
		response.Header().Set("ETag", `"etag-`+strconv.Itoa(number)+`"`)
	case request.Method == http.MethodPost && query.Get("uploadId") == "up-1":
		f.done = true
	case request.Method == http.MethodDelete && query.Get("uploadId") == "up-1":
		f.aborted = true
		response.WriteHeader(http.StatusNoContent)
	case request.Method == http.MethodPut:
		f.single = body
	default:
		f.t.Errorf("unexpected request %s %s", request.Method, request.URL)
		response.WriteHeader(http.StatusBadRequest)
	}
}

func (f *fakeMultipartS3) assembled() []byte {
	var out []byte
	for i := 1; i <= len(f.parts); i++ {
		out = append(out, f.parts[i]...)
	}
	return out
}

func newFakeS3Storage(t *testing.T, handler http.Handler) *s3Storage {
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	storage, err := newS3Storage(config.Config{Transcription: config.TranscriptionConfig{
		S3Endpoint: server.URL, S3Region: "us-east-1", S3Bucket: "media", S3AccessKey: "access", S3SecretKey: "secret",
	}})
	if err != nil {
		t.Fatal(err)
	}
	return storage
}

func TestUploadFileSplitsLargeFilesBelowTheProxyLimit(t *testing.T) {
	fake := &fakeMultipartS3{t: t, limit: 1000, parts: map[int][]byte{}}
	storage := newFakeS3Storage(t, fake)
	payload := bytes.Repeat([]byte("0123456789"), 250) // 2500 bytes: three parts of at most 1000
	if err := storage.uploadFile(context.Background(), "a.wav", bytes.NewReader(payload), int64(len(payload)), 1000, "audio/wav"); err != nil {
		t.Fatal(err)
	}
	if !fake.done || len(fake.parts) != 3 || !bytes.Equal(fake.assembled(), payload) {
		t.Fatalf("multipart upload incomplete: done=%v parts=%d", fake.done, len(fake.parts))
	}
}

func TestUploadFileUsesOnePutForSmallFiles(t *testing.T) {
	fake := &fakeMultipartS3{t: t, limit: 1000, parts: map[int][]byte{}}
	storage := newFakeS3Storage(t, fake)
	payload := []byte("RIFF small file")
	reader := bytes.NewReader(payload)
	_, _ = reader.Seek(5, io.SeekStart) // the caller's read position must not matter
	if err := storage.uploadFile(context.Background(), "a.wav", reader, int64(len(payload)), 1000, "audio/wav"); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(fake.single, payload) || len(fake.parts) != 0 {
		t.Fatalf("small file should be one PUT, got %q and %d parts", fake.single, len(fake.parts))
	}
}

func TestUploadFileAbortsAFailedMultipartUpload(t *testing.T) {
	fake := &fakeMultipartS3{t: t, limit: 1000, parts: map[int][]byte{}, failAt: 2}
	storage := newFakeS3Storage(t, fake)
	payload := bytes.Repeat([]byte("x"), 2500)
	if err := storage.uploadFile(context.Background(), "a.wav", bytes.NewReader(payload), int64(len(payload)), 1000, "audio/wav"); err == nil {
		t.Fatal("expected the failing part to fail the upload")
	}
	if !fake.aborted || fake.done {
		t.Fatalf("failed upload must be aborted, not completed: aborted=%v done=%v", fake.aborted, fake.done)
	}
}
