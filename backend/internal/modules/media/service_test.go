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
