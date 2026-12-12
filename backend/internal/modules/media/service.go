// Package media issues presigned object-storage upload URLs and registers verified image assets.
package media

import (
	"context"
	"errors"
	"fmt"
	"path"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/platform/r2"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

const (
	// MaxUploadBytes restricts single image uploads to 5 MiB.
	MaxUploadBytes int64 = 5 * 1024 * 1024
	// PresignTTL defines how long a browser upload URL remains valid.
	PresignTTL = 15 * time.Minute
)

var (
	// ErrInvalidInput indicates a file MIME, size, scope, or object key failed validation.
	ErrInvalidInput = errors.New("invalid media upload input")
	// ErrNotFound indicates the target object was not found in object storage.
	ErrNotFound = errors.New("uploaded media object not found")
	// ErrStorageUnavailable indicates object storage is not configured or reachable.
	ErrStorageUnavailable = errors.New("media object storage is unavailable")
)

var relativeImageKey = regexp.MustCompile(`^[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$`)

// ValidImageKey accepts the relative asset paths understood by the storefront and admin media resolver.
func ValidImageKey(key string) bool {
	return len(key) <= 500 && relativeImageKey.MatchString(key) && path.Clean(key) == key
}

var validObjectKeyRe = regexp.MustCompile(
	`^uploads/(skus|products|storefront)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif)$`,
)

var allowedImageExtensions = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
	"image/avif": ".avif",
}

// ObjectStorage defines the consumer-side object storage operations needed by media uploads.
type ObjectStorage interface {
	EnsureBucket(ctx context.Context) error
	PresignPutObject(objectKey, contentType string, expires time.Duration) (r2.PresignedPut, error)
	HeadObject(ctx context.Context, objectKey string) (r2.ObjectMeta, error)
	PublicURL(objectKey string) string
}

// Repository defines database persistence for verified uploaded media assets.
type Repository interface {
	UpsertMediaAsset(ctx context.Context, arg sqlcgen.UpsertMediaAssetParams) (sqlcgen.MediaAsset, error)
}

// PresignInput specifies the file MIME type, size, and target catalog scope for presigning.
type PresignInput struct {
	ContentType string `json:"content_type" doc:"MIME type (image/jpeg, image/png, image/webp, image/avif)"`
	SizeBytes   int64  `json:"size_bytes" minimum:"1" doc:"Original file byte size (<= 5 MiB)"`
	Scope       string `json:"scope" default:"sku" enum:"sku,product,storefront" doc:"Target resource directory"`
}

// PresignResult contains the direct-to-storage PUT URL and required request headers.
type PresignResult struct {
	ObjectKey       string            `json:"object_key" doc:"Relative object key to persist after completion"`
	UploadURL       string            `json:"upload_url" doc:"Pre-signed S3/R2 PUT URL"`
	PublicURL       string            `json:"public_url" doc:"Public CDN/MinIO preview URL"`
	Method          string            `json:"method" doc:"HTTP upload method (PUT)"`
	RequiredHeaders map[string]string `json:"required_headers" nullable:"false" doc:"Headers required during upload PUT"`
	ExpiresAt       time.Time         `json:"expires_at" doc:"URL expiration UTC timestamp"`
}

// CompleteInput verifies an uploaded object key and captures intrinsic image dimensions.
type CompleteInput struct {
	ObjectKey string `json:"object_key" minLength:"10" maxLength:"255" doc:"Uploaded relative object key"`
	Width     int32  `json:"width" minimum:"0" maximum:"20000" doc:"Intrinsic image width in pixels"`
	Height    int32  `json:"height" minimum:"0" maximum:"20000" doc:"Intrinsic image height in pixels"`
}

// Asset describes a verified uploaded image registered in PostgreSQL.
type Asset struct {
	ID          int64     `json:"id" doc:"Media asset ID"`
	ObjectKey   string    `json:"object_key" doc:"Relative storage object key"`
	PublicURL   string    `json:"public_url" doc:"Public CDN/MinIO image URL"`
	ContentType string    `json:"content_type" doc:"Verified MIME type"`
	SizeBytes   int64     `json:"size_bytes" doc:"Verified size in bytes"`
	Width       int32     `json:"width" doc:"Intrinsic width in pixels"`
	Height      int32     `json:"height" doc:"Intrinsic height in pixels"`
	CreatedAt   time.Time `json:"created_at" doc:"UTC creation timestamp"`
}

// Service coordinates direct-to-R2/MinIO presigned uploads and completion verification.
type Service struct {
	storage ObjectStorage
	repo    Repository
}

// NewService constructs a media upload Service with storage client and persistence repository.
func NewService(storage ObjectStorage, repo Repository) *Service {
	return &Service{
		storage: storage,
		repo:    repo,
	}
}

// PresignUpload validates MIME/size/scope and returns a short-lived presigned PUT URL.
func (s *Service) PresignUpload(ctx context.Context, in PresignInput) (PresignResult, error) {
	if s.storage == nil {
		return PresignResult{}, ErrStorageUnavailable
	}

	normalizedCT := normalizeContentType(in.ContentType)
	ext, ok := allowedImageExtensions[normalizedCT]
	if !ok {
		return PresignResult{}, fmt.Errorf(
			"%w: unsupported content_type %q (allowed: image/jpeg, image/png, image/webp, image/avif)",
			ErrInvalidInput,
			in.ContentType,
		)
	}
	if in.SizeBytes <= 0 || in.SizeBytes > MaxUploadBytes {
		return PresignResult{}, fmt.Errorf(
			"%w: size_bytes must be between 1 and %d bytes",
			ErrInvalidInput,
			MaxUploadBytes,
		)
	}

	scope := strings.ToLower(strings.TrimSpace(in.Scope))
	if scope == "" {
		scope = "sku"
	}
	directories := map[string]string{"sku": "skus", "product": "products", "storefront": "storefront"}
	directory, ok := directories[scope]
	if !ok {
		return PresignResult{}, fmt.Errorf("%w: unknown upload scope", ErrInvalidInput)
	}

	if err := s.storage.EnsureBucket(ctx); err != nil {
		return PresignResult{}, fmt.Errorf("%w: %w", ErrStorageUnavailable, err)
	}

	objectKey := fmt.Sprintf("uploads/%s/%s%s", directory, uuid.NewString(), ext)
	put, err := s.storage.PresignPutObject(objectKey, normalizedCT, PresignTTL)
	if err != nil {
		return PresignResult{}, fmt.Errorf("presign put %q: %w", objectKey, err)
	}

	headers := make(map[string]string, len(put.RequiredHeaders))
	for k, v := range put.RequiredHeaders {
		headers[k] = v
	}

	return PresignResult{
		ObjectKey:       put.ObjectKey,
		UploadURL:       put.UploadURL,
		PublicURL:       put.PublicURL,
		Method:          put.Method,
		RequiredHeaders: headers,
		ExpiresAt:       put.ExpiresAt,
	}, nil
}

// CompleteUpload verifies via HeadObject that the image exists and conforms to policy before DB registration.
func (s *Service) CompleteUpload(ctx context.Context, in CompleteInput) (Asset, error) {
	if s.storage == nil || s.repo == nil {
		return Asset{}, ErrStorageUnavailable
	}

	cleanedKey := strings.TrimLeft(strings.TrimSpace(in.ObjectKey), "/")
	if !validObjectKeyRe.MatchString(cleanedKey) {
		return Asset{}, fmt.Errorf("%w: invalid uploaded object_key format", ErrInvalidInput)
	}
	if in.Width < 0 || in.Height < 0 {
		return Asset{}, fmt.Errorf("%w: image dimensions cannot be negative", ErrInvalidInput)
	}

	meta, err := s.storage.HeadObject(ctx, cleanedKey)
	if err != nil {
		if errors.Is(err, r2.ErrNotFound) {
			return Asset{}, fmt.Errorf("%w: %s", ErrNotFound, cleanedKey)
		}
		return Asset{}, fmt.Errorf("%w: head object %s: %w", ErrStorageUnavailable, cleanedKey, err)
	}

	if meta.SizeBytes <= 0 || meta.SizeBytes > MaxUploadBytes {
		return Asset{}, fmt.Errorf(
			"%w: stored object size %d exceeds limit %d",
			ErrInvalidInput,
			meta.SizeBytes,
			MaxUploadBytes,
		)
	}

	normalizedCT := normalizeContentType(meta.ContentType)
	expectedExt, ok := allowedImageExtensions[normalizedCT]
	if !ok || path.Ext(cleanedKey) != expectedExt {
		return Asset{}, fmt.Errorf(
			"%w: stored content_type %q does not match allowed image extension",
			ErrInvalidInput,
			meta.ContentType,
		)
	}

	row, err := s.repo.UpsertMediaAsset(ctx, sqlcgen.UpsertMediaAssetParams{
		ObjectKey:   cleanedKey,
		ContentType: normalizedCT,
		SizeBytes:   meta.SizeBytes,
		Width:       in.Width,
		Height:      in.Height,
	})
	if err != nil {
		return Asset{}, fmt.Errorf("upsert media asset %q: %w", cleanedKey, err)
	}

	return Asset{
		ID:          row.ID,
		ObjectKey:   row.ObjectKey,
		PublicURL:   s.storage.PublicURL(row.ObjectKey),
		ContentType: row.ContentType,
		SizeBytes:   row.SizeBytes,
		Width:       row.Width,
		Height:      row.Height,
		CreatedAt:   row.CreatedAt.UTC(),
	}, nil
}

func normalizeContentType(raw string) string {
	base, _, _ := strings.Cut(raw, ";")
	return strings.TrimSpace(strings.ToLower(base))
}
