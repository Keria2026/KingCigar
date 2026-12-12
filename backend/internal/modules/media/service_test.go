package media_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/modules/media"
	"github.com/king-cigar/backend/internal/platform/r2"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

type stubStorage struct{}

func (stubStorage) EnsureBucket(_ context.Context) error { return nil }
func (stubStorage) PresignPutObject(key, ct string, exp time.Duration) (r2.PresignedPut, error) {
	return r2.PresignedPut{
		UploadURL:       "http://localhost:19000/king-cigar-media/" + key,
		ObjectKey:       key,
		PublicURL:       "http://localhost:19000/king-cigar-media/" + key,
		Method:          "PUT",
		RequiredHeaders: map[string]string{"Content-Type": ct},
		ExpiresAt:       time.Now().UTC().Add(exp),
	}, nil
}
func (stubStorage) HeadObject(_ context.Context, _ string) (r2.ObjectMeta, error) {
	return r2.ObjectMeta{ContentType: "image/webp", SizeBytes: 1024}, nil
}
func (stubStorage) PublicURL(key string) string {
	return "http://localhost:19000/king-cigar-media/" + key
}

type stubRepo struct{}

func (stubRepo) UpsertMediaAsset(_ context.Context, arg sqlcgen.UpsertMediaAssetParams) (sqlcgen.MediaAsset, error) {
	return sqlcgen.MediaAsset{
		ID:          1,
		ObjectKey:   arg.ObjectKey,
		ContentType: arg.ContentType,
		SizeBytes:   arg.SizeBytes,
		Width:       arg.Width,
		Height:      arg.Height,
		CreatedAt:   time.Now().UTC(),
	}, nil
}

func TestMediaPresignValidation(t *testing.T) {
	t.Parallel()

	svc := media.NewService(stubStorage{}, stubRepo{})
	res, err := svc.PresignUpload(t.Context(), media.PresignInput{
		ContentType: "image/webp",
		SizeBytes:   2048,
		Scope:       "sku",
	})
	if err != nil {
		t.Fatalf("PresignUpload unexpected error: %v", err)
	}
	if res.ObjectKey == "" || res.Method != "PUT" {
		t.Fatalf("unexpected PresignUpload result: %+v", res)
	}

	if _, err := svc.PresignUpload(t.Context(), media.PresignInput{
		ContentType: "application/pdf",
		SizeBytes:   2048,
		Scope:       "sku",
	}); !errors.Is(err, media.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for invalid MIME, got %v", err)
	}
}

type uploadStorage struct {
	stubStorage
	meta r2.ObjectMeta
	err  error
}

func (s uploadStorage) HeadObject(context.Context, string) (r2.ObjectMeta, error) {
	return s.meta, s.err
}

func TestUploadBoundaries(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	unconfigured := media.NewService(nil, nil)
	if _, err := unconfigured.PresignUpload(ctx, media.PresignInput{}); !errors.Is(err, media.ErrStorageUnavailable) {
		t.Fatalf("missing storage: %v", err)
	}
	if _, err := unconfigured.CompleteUpload(ctx, media.CompleteInput{}); !errors.Is(err, media.ErrStorageUnavailable) {
		t.Fatalf("missing repository: %v", err)
	}
	svc := media.NewService(stubStorage{}, stubRepo{})
	for _, in := range []media.PresignInput{
		{ContentType: "image/webp", SizeBytes: 0},
		{ContentType: "image/jpeg", SizeBytes: media.MaxUploadBytes + 1},
		{ContentType: "image/png", SizeBytes: 1, Scope: "unregistered"},
	} {
		if _, err := svc.PresignUpload(ctx, in); !errors.Is(err, media.ErrInvalidInput) {
			t.Errorf("presign %+v: %v", in, err)
		}
	}
	for _, scope := range []string{"", "product", "storefront"} {
		url, err := svc.PresignUpload(ctx, media.PresignInput{ContentType: " IMAGE/WebP; charset=binary", SizeBytes: media.MaxUploadBytes, Scope: scope})
		if err != nil {
			t.Fatal(err)
		}
		meta := r2.ObjectMeta{ContentType: "image/webp", SizeBytes: media.MaxUploadBytes}
		complete := media.NewService(uploadStorage{meta: meta}, stubRepo{})
		asset, err := complete.CompleteUpload(ctx, media.CompleteInput{ObjectKey: "/" + url.ObjectKey, Width: 1024, Height: 768})
		if err != nil || asset.ObjectKey != url.ObjectKey || asset.Width != 1024 || asset.Height != 768 || asset.SizeBytes != media.MaxUploadBytes || asset.PublicURL != url.PublicURL {
			t.Fatalf("asset for %q: %+v, %v", scope, asset, err)
		}
	}
}

func TestRejectUnverifiedMedia(t *testing.T) {
	t.Parallel()
	const key = "uploads/skus/da458c5b-12bb-41b6-8b94-37ab8a328d6b.webp"
	for _, tc := range []struct {
		name    string
		key     string
		width   int32
		storage uploadStorage
		want    error
	}{
		{"unknown directory", "uploads/cat.jpg", 1, uploadStorage{}, media.ErrInvalidInput},
		{"negative dimensions", key, -1, uploadStorage{}, media.ErrInvalidInput},
		{"missing", key, 1, uploadStorage{err: r2.ErrNotFound}, media.ErrNotFound},
		{"timeout", key, 1, uploadStorage{err: context.DeadlineExceeded}, media.ErrStorageUnavailable},
		{"oversized", key, 1, uploadStorage{meta: r2.ObjectMeta{SizeBytes: media.MaxUploadBytes + 1, ContentType: "image/webp"}}, media.ErrInvalidInput},
		{"mismatched extension", key, 1, uploadStorage{meta: r2.ObjectMeta{SizeBytes: 100, ContentType: "image/png"}}, media.ErrInvalidInput},
	} {
		t.Run(tc.name, func(t *testing.T) {
			svc := media.NewService(tc.storage, stubRepo{})
			if _, err := svc.CompleteUpload(t.Context(), media.CompleteInput{ObjectKey: tc.key, Width: tc.width}); !errors.Is(err, tc.want) {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
		})
	}
}
