package server

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"io"
	"testing"

	"github.com/google/uuid"
)

func TestPCMRangeWriterCutsAcrossWrites(t *testing.T) {
	var out bytes.Buffer
	w := &pcmRangeWriter{writer: &out, skip: 3, remaining: 4}
	if n, err := w.Write([]byte{0, 1}); n != 2 || err != nil {
		t.Fatalf("first write = %d, %v", n, err)
	}
	if n, err := w.Write([]byte{2, 3, 4}); n != 3 || err != nil {
		t.Fatalf("second write = %d, %v", n, err)
	}
	n, err := w.Write([]byte{5, 6, 7, 8})
	if n != 4 || !errors.Is(err, errPCMRangeComplete) {
		t.Fatalf("third write = %d, %v", n, err)
	}
	if got := out.Bytes(); !bytes.Equal(got, []byte{3, 4, 5, 6}) {
		t.Fatalf("kept %v", got)
	}
}

// pcmOf returns ms milliseconds of PCM whose bytes all carry value.
func pcmOf(ms int64, value byte) []byte {
	return bytes.Repeat([]byte{value}, int(ms*32))
}

func fakeDecoder(recordings map[uuid.UUID][]byte) pcmDecoder {
	return func(_ context.Context, id uuid.UUID, output io.Writer) (int64, error) {
		n, err := output.Write(recordings[id])
		return int64(n), err
	}
}

func TestCutTimelinePCMPlacesRecordingsByTheirStart(t *testing.T) {
	first, second := uuid.New(), uuid.New()
	// The first recording covers 0–100 ms. The capture paused and resumed at 150 ms
	// on the timeline; a plain concatenation would put the second recording at 100.
	decode := fakeDecoder(map[uuid.UUID][]byte{first: pcmOf(100, 1), second: pcmOf(100, 2)})
	spans := []recordingSpan{
		{id: first, startMs: sql.NullInt64{Int64: 0, Valid: true}},
		{id: second, startMs: sql.NullInt64{Int64: 150, Valid: true}},
	}
	var out bytes.Buffer
	written, audio, err := cutTimelinePCM(context.Background(), spans, 80, 200, &out, decode)
	if err != nil {
		t.Fatal(err)
	}
	want := append(append(pcmOf(20, 1), pcmOf(50, 0)...), pcmOf(50, 2)...)
	if !bytes.Equal(out.Bytes(), want) {
		t.Fatalf("cut %d bytes, want %d", out.Len(), len(want))
	}
	if written != int64(len(want)) || audio != 70*32 {
		t.Fatalf("written %d, audio %d", written, audio)
	}

	// An item inside the second recording skips the first one entirely.
	out.Reset()
	if _, _, err := cutTimelinePCM(context.Background(), spans, 170, 190, &out, decode); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(out.Bytes(), pcmOf(20, 2)) {
		t.Fatalf("second recording cut %v bytes", out.Len())
	}
}

func TestCutTimelinePCMWithoutStartsConcatenates(t *testing.T) {
	first, second := uuid.New(), uuid.New()
	decode := fakeDecoder(map[uuid.UUID][]byte{first: pcmOf(100, 1), second: pcmOf(100, 2)})
	var out bytes.Buffer
	if _, _, err := cutTimelinePCM(context.Background(), []recordingSpan{{id: first}, {id: second}}, 90, 110, &out, decode); err != nil {
		t.Fatal(err)
	}
	if want := append(pcmOf(10, 1), pcmOf(10, 2)...); !bytes.Equal(out.Bytes(), want) {
		t.Fatalf("cut %d bytes", out.Len())
	}
}
