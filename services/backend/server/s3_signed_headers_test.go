package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

// Every header named in SignedHeaders must reach the server, or a strict S3 service
// (Ceph RGW) answers SignatureDoesNotMatch.
func TestS3RequestsSendEverySignedHeader(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get("Authorization")
		_, signed, _ := strings.Cut(auth, "SignedHeaders=")
		signed, _, _ = strings.Cut(signed, ",")
		for _, name := range strings.Split(signed, ";") {
			present := r.Header.Get(name) != ""
			if name == "host" {
				present = r.Host != ""
			}
			if name == "content-length" {
				present = r.ContentLength >= 0 && len(r.TransferEncoding) == 0 && r.Header.Get("Content-Length") != ""
			}
			if !present {
				t.Errorf("%s: signed header %q was not sent", r.Method, name)
			}
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	endpoint, _ := url.Parse(srv.URL)
	s := &s3Storage{endpoint: endpoint, bucket: "b", region: "us-east-1", access: "a", secret: "s", client: srv.Client()}
	ctx := context.Background()
	body, err := s.get(ctx, "rec/part-00000000")
	if err != nil {
		t.Fatal(err)
	}
	body.Close()
	if err := s.put(ctx, "rec/part-00000000", []byte("audio"), "application/octet-stream"); err != nil {
		t.Fatal(err)
	}
	if err := s.put(ctx, "rec/empty", nil, ""); err != nil {
		t.Fatal(err)
	}
	if err := s.delete(ctx, "rec/part-00000000"); err != nil {
		t.Fatal(err)
	}
}
