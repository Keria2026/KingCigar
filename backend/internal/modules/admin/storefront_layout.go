package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// HomepageWorkspace exposes the current draft, published revision, and optimistic-lock version.
type HomepageWorkspace struct {
	Revision       int64                  `json:"revision" minimum:"0" doc:"Current optimistic-lock revision"`
	Draft          store.HomepageRevision `json:"draft" doc:"Current editable homepage revision"`
	Published      store.HomepageRevision `json:"published" doc:"Revision visible on the public storefront"`
	Dirty          bool                   `json:"dirty" doc:"Whether draft content differs from published content"`
	DraftUpdatedAt *time.Time             `json:"draft_updated_at,omitempty" doc:"Last draft save timestamp"`
	PublishedAt    *time.Time             `json:"published_at,omitempty" doc:"Last publish timestamp"`
}

// SaveHomepageLayoutInput submits a complete revision with its expected lock version.
type SaveHomepageLayoutInput struct {
	ExpectedRevision int64                  `json:"expected_revision" minimum:"0" doc:"Revision returned by the last workspace read"`
	Revision         store.HomepageRevision `json:"revision" doc:"Complete homepage revision to save or publish"`
}

// ResetHomepageLayoutInput identifies the draft version to discard.
type ResetHomepageLayoutInput struct {
	ExpectedRevision int64 `json:"expected_revision" minimum:"0" doc:"Revision returned by the last workspace read"`
}

// GetHomepageWorkspace loads both revisions, falling back to the current theme when never customized.
func (s *Service) GetHomepageWorkspace(ctx context.Context) (HomepageWorkspace, error) {
	if s.pool != nil {
		row, err := sqlcgen.New(s.pool).GetStorefrontLayoutDocument(ctx)
		if !errors.Is(err, pgx.ErrNoRows) {
			return workspaceFromRow(row, err)
		}
	}
	theme, err := s.GetStorefrontSettings(ctx)
	if err != nil {
		return HomepageWorkspace{}, err
	}
	return HomepageWorkspace{
		Draft: store.DefaultHomepageRevision(theme), Published: store.DefaultHomepageRevision(theme),
	}, nil
}

func workspaceFromRow(row sqlcgen.StorefrontLayoutDocument, err error) (HomepageWorkspace, error) {
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("read homepage document: %w", err)
	}
	draft, err := decodeHomepageRevision(row.DraftJson)
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("decode homepage draft: %w", err)
	}
	published, err := decodeHomepageRevision(row.PublishedJson)
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("decode published homepage: %w", err)
	}
	return HomepageWorkspace{
		Revision: row.Revision, Draft: draft, Published: published,
		Dirty:          !reflect.DeepEqual(draft, published),
		DraftUpdatedAt: timePointerUTC(row.DraftUpdatedAt), PublishedAt: timePointerUTC(row.PublishedAt),
	}, nil
}

// SaveHomepageDraft persists only the draft JSON without changing the public storefront.
func (s *Service) SaveHomepageDraft(ctx context.Context, in SaveHomepageLayoutInput) (HomepageWorkspace, error) {
	if s.pool == nil {
		return HomepageWorkspace{}, ErrNotFound
	}
	draft := in.Revision
	syncLegacyThemeFlags(&draft)
	if err := store.ValidateHomepageRevision(draft); err != nil {
		return HomepageWorkspace{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}
	payload, err := json.Marshal(draft)
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("marshal homepage draft: %w", err)
	}
	q := sqlcgen.New(s.pool)
	var row sqlcgen.StorefrontLayoutDocument
	if in.ExpectedRevision == 0 {
		theme, themeErr := s.GetStorefrontSettings(ctx)
		if themeErr != nil {
			return HomepageWorkspace{}, themeErr
		}
		published, encodeErr := json.Marshal(store.DefaultHomepageRevision(theme))
		if encodeErr != nil {
			return HomepageWorkspace{}, fmt.Errorf("marshal default homepage: %w", encodeErr)
		}
		row, err = q.InsertStorefrontLayoutDocument(ctx, sqlcgen.InsertStorefrontLayoutDocumentParams{
			DraftJson: payload, PublishedJson: published,
		})
	} else {
		row, err = q.UpdateStorefrontLayoutDraft(ctx, sqlcgen.UpdateStorefrontLayoutDraftParams{
			DraftJson: payload, ExpectedRevision: in.ExpectedRevision,
		})
	}
	return workspaceFromRow(row, layoutWriteError(err))
}

// PublishHomepage atomically publishes the supplied draft and synchronizes legacy theme settings.
func (s *Service) PublishHomepage(ctx context.Context, in SaveHomepageLayoutInput) (HomepageWorkspace, error) {
	revision := in.Revision
	syncLegacyThemeFlags(&revision)
	return s.publishHomepageRevisions(ctx, in.ExpectedRevision, revision, revision)
}

func (s *Service) publishHomepageRevisions(ctx context.Context, expected int64, draft, published store.HomepageRevision) (HomepageWorkspace, error) {
	if s.pool == nil {
		return HomepageWorkspace{}, ErrNotFound
	}
	for _, revision := range []store.HomepageRevision{draft, published} {
		if err := store.ValidateHomepageRevision(revision); err != nil {
			return HomepageWorkspace{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
		}
	}
	draftJSON, err := json.Marshal(draft)
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("marshal homepage draft: %w", err)
	}
	publishedJSON, err := json.Marshal(published)
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("marshal published homepage: %w", err)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return HomepageWorkspace{}, fmt.Errorf("begin publish homepage: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := sqlcgen.New(tx)
	var row sqlcgen.StorefrontLayoutDocument
	if expected == 0 {
		row, err = q.InsertStorefrontLayoutDocument(ctx, sqlcgen.InsertStorefrontLayoutDocumentParams{DraftJson: draftJSON, PublishedJson: publishedJSON})
	} else {
		row, err = q.PublishStorefrontLayoutDocument(ctx, sqlcgen.PublishStorefrontLayoutDocumentParams{
			DraftJson: draftJSON, PublishedJson: publishedJSON, ExpectedRevision: expected,
		})
	}
	workspace, err := workspaceFromRow(row, layoutWriteError(err))
	if err != nil {
		return HomepageWorkspace{}, err
	}
	if _, err := q.UpdateStoreThemeSettings(ctx, themeSettingsParams(published.Theme)); err != nil {
		return HomepageWorkspace{}, fmt.Errorf("synchronize published theme: %w", err)
	}
	if err := recordAudit(ctx, q, "storefront.homepage_published", "storefront_layout", "home",
		"Published homepage visual layout", map[string]string{"expected_revision": fmt.Sprint(expected)}); err != nil {
		return HomepageWorkspace{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return HomepageWorkspace{}, fmt.Errorf("commit publish homepage: %w", err)
	}
	return workspace, nil
}

// ResetHomepageDraft discards the draft while preserving the currently published revision.
func (s *Service) ResetHomepageDraft(ctx context.Context, in ResetHomepageLayoutInput) (HomepageWorkspace, error) {
	if s.pool == nil {
		return HomepageWorkspace{}, ErrNotFound
	}
	if in.ExpectedRevision == 0 {
		workspace, err := s.GetHomepageWorkspace(ctx)
		if err == nil && workspace.Revision != 0 {
			return HomepageWorkspace{}, ErrConflict
		}
		return workspace, err
	}
	row, err := sqlcgen.New(s.pool).ResetStorefrontLayoutDraft(ctx, in.ExpectedRevision)
	return workspaceFromRow(row, layoutWriteError(err))
}

func layoutWriteError(err error) error {
	var pgErr *pgconn.PgError
	if errors.Is(err, pgx.ErrNoRows) || (errors.As(err, &pgErr) && pgErr.Code == "23505") {
		return fmt.Errorf("%w: homepage was changed by another operator", ErrConflict)
	}
	return err
}

func decodeHomepageRevision(payload []byte) (store.HomepageRevision, error) {
	var revision store.HomepageRevision
	if err := json.Unmarshal(payload, &revision); err != nil {
		return store.HomepageRevision{}, err
	}
	if err := store.ValidateHomepageRevision(revision); err != nil {
		return store.HomepageRevision{}, err
	}
	return revision, nil
}

func syncLegacyThemeFlags(revision *store.HomepageRevision) {
	for _, section := range revision.Layout.Sections {
		switch section.Kind {
		case "quick_strip":
			revision.Theme.ShowQuickStrip = section.Enabled
		case "editorial":
			revision.Theme.ShowEditorial = section.Enabled
		case "reviews":
			revision.Theme.ShowReviews = section.Enabled
		case "journal":
			revision.Theme.ShowJournal = section.Enabled
		}
	}
}

func themeSettingsParams(theme store.ThemeSettings) sqlcgen.UpdateStoreThemeSettingsParams {
	return sqlcgen.UpdateStoreThemeSettingsParams{
		ThemePreset:          strings.TrimSpace(theme.ThemePreset),
		TopbarZh:             strings.TrimSpace(theme.TopbarZh),
		TopbarEn:             strings.TrimSpace(theme.TopbarEn),
		HeroHeadlineOverride: strings.TrimSpace(theme.HeroHeadlineOverride),
		AccentGoldHex:        strings.TrimSpace(theme.AccentGoldHex),
		ShowQuickStrip:       theme.ShowQuickStrip,
		ShowEditorial:        theme.ShowEditorial,
		ShowReviews:          theme.ShowReviews,
		ShowJournal:          theme.ShowJournal,
	}
}

func timePointerUTC(value time.Time) *time.Time {
	utc := value.UTC()
	return &utc
}
