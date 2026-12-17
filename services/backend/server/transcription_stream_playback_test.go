package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/binary"
	"io"
	"justai-backend/security"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
)

func TestStreamPlaybackTopicRanges(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	session, source, first, second := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	// Topic [10,14) ms. The first recording ends at 11, the next starts at 12.
	mock.ExpectQuery("SELECT r.id,r.source_id").WithArgs(session).WillReturnRows(sqlmock.NewRows([]string{"id", "source", "bytes", "start", "expires", "completed", "origin", "end"}).
		AddRow(first, source, 44+11*32, 0, nil, nil, 10, 14).
		AddRow(second, source, 44+8*32, 12, nil, nil, 10, 14))
	tracks, err := loadStreamTracks(context.Background(), db, session)
	if err != nil {
		t.Fatal(err)
	}
	track := tracks[source]
	if track == nil || track.recording.Bytes != 172 || track.recording.PlaybackURL == "" {
		t.Fatalf("track: %+v", track)
	}
	for _, test := range []struct {
		request string
		status  int
		want    []byte
		offsets []int64
	}{
		{"bytes=0-43", 206, nil, nil},
		{"bytes=44-107", 206, append(bytes.Repeat([]byte{1}, 32), make([]byte, 32)...), []int64{364}},
		{"bytes=110-", 206, bytes.Repeat([]byte{2}, 62), []int64{46}},
		{"bytes=172-", 416, nil, nil},
		{"bytes=74-109", 206, append(append([]byte{1, 1}, make([]byte, 32)...), 2, 2), []int64{394, 44}},
	} {
		t.Run(test.request, func(t *testing.T) {
			var offsets []int64
			wav := newStreamWAV(track, func(id uuid.UUID, offset int64) (io.ReadCloser, error) {
				offsets = append(offsets, offset)
				value := byte(1)
				if id == second {
					value = 2
				}
				return io.NopCloser(bytes.NewReader(bytes.Repeat([]byte{value}, 512))), nil
			})
			defer wav.close()
			req := httptest.NewRequest("GET", "/", nil)
			req.Header.Set("Range", test.request)
			rec := httptest.NewRecorder()
			rec.Header().Set("Content-Type", "audio/wav")
			http.ServeContent(rec, req, "track.wav", time.Time{}, wav)
			if rec.Code != test.status || len(offsets) != len(test.offsets) {
				t.Fatalf("status %d offsets %v", rec.Code, offsets)
			}
			for i, v := range offsets {
				if v != test.offsets[i] {
					t.Fatalf("offsets %v", offsets)
				}
			}
			if test.want != nil && !bytes.Equal(rec.Body.Bytes(), test.want) {
				t.Fatalf("audio %v", rec.Body.Bytes())
			}
			if test.request == "bytes=0-43" && (rec.Body.Len() != 44 || binary.LittleEndian.Uint32(rec.Body.Bytes()[40:]) != 128) {
				t.Fatal("wrong WAV size")
			}
		})
	}
}

func TestStreamPlaybackSeeksEncryptedPart(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	id := uuid.New()
	key := bytes.Repeat([]byte{7}, 32)
	box := security.NewSecretBox(bytes.Repeat([]byte{9}, 32))
	wrapped, err := box.Encrypt(base64.RawStdEncoding.EncodeToString(key))
	if err != nil {
		t.Fatal(err)
	}
	m := &TranscriptionManager{DB: db, Secrets: box}
	root := t.TempDir()
	m.Config.Transcription.LocalStoragePath = root
	sealed, err := sealAudioChunk(key, []byte("0123456789"))
	if err != nil {
		t.Fatal(err)
	}
	// Deliberately omit earlier parts. Playback must start inside part 500.
	if err = os.WriteFile(filepath.Join(root, "part-00000500.enc"), sealed, 0600); err != nil {
		t.Fatal(err)
	}
	mock.ExpectQuery("SELECT storage_driver, storage_key, mime_type").WithArgs(id).WillReturnRows(sqlmock.NewRows([]string{"driver", "key", "mime", "wrapped"}).AddRow("local", ".", "audio/wav", wrapped))
	mock.ExpectQuery("SELECT part, stop-payload_bytes").WithArgs(id, 100004).WillReturnRows(sqlmock.NewRows([]string{"part", "before"}).AddRow(500, 100000))
	r, err := m.openRecordingAt(context.Background(), id, 100004)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	got, err := io.ReadAll(r)
	if err != nil || string(got) != "456789" {
		t.Fatalf("got %q, err %v", got, err)
	}
}
