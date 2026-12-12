package r2_test

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/platform/r2"
)

func TestStorageInputAndFailureHandling(t *testing.T) {
	for _, cfg := range []r2.Config{{Endpoint: "file:///tmp"}, {Endpoint: "http://example.test"}, {Endpoint: "https://example.test", Bucket: "images"}} {
		if _, err := r2.NewClient(cfg); err == nil {
			t.Error("incomplete storage configuration accepted")
		}
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/images/missing" || r.URL.Path == "/empty" && r.Method == http.MethodHead {
			w.WriteHeader(404)
			return
		}
		w.WriteHeader(503)
	}))
	defer server.Close()
	for _, bucket := range []string{"images", "empty"} {
		client, err := r2.NewClient(r2.Config{Endpoint: server.URL, Bucket: bucket, AccessKeyID: "qa", SecretAccessKey: "qa"})
		if err != nil {
			t.Fatal(err)
		}
		if client.PublicURL("") != "" || client.PublicURL("/test") != server.URL+"/"+bucket+"/test" {
			t.Error("public URL mismatch")
		}
		for _, pair := range [][2]string{{"", "image/png"}, {"key", ""}} {
			if _, err := client.PresignPutObject(pair[0], pair[1], time.Minute); err == nil {
				t.Errorf("presigned invalid upload: %v", pair)
			}
		}
		if err := client.EnsureBucket(t.Context()); err == nil {
			t.Errorf("accepted unavailable bucket %s", bucket)
		}
		for _, key := range []string{"", "unavailable", "missing"} {
			_, err := client.HeadObject(t.Context(), key)
			if err == nil || errors.Is(err, r2.ErrNotFound) != (key == "missing" && bucket == "images") {
				t.Errorf("head %s/%s: %v", bucket, key, err)
			}
		}
	}
}
