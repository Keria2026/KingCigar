package admin_test

import (
	"errors"
	"net/http"
	"net/url"
	"os"
	"testing"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

func TestHomepageDraftPublishConflictAndReset(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}
	// Shadow the three writable tables on one dedicated PostgreSQL session.
	testURL, err := url.Parse(dsn)
	if err != nil {
		t.Fatal(err)
	}
	params := testURL.Query()
	params.Set("pool_max_conns", "1")
	testURL.RawQuery = params.Encode()
	pool, err := db.NewPool(t.Context(), testURL.String())
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping homepage layout integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)
	ctx := t.Context()
	_, err = pool.Exec(ctx, `
		CREATE TEMP TABLE storefront_layout_documents (LIKE public.storefront_layout_documents INCLUDING ALL);
		CREATE TEMP TABLE store_theme_settings (LIKE public.store_theme_settings INCLUDING ALL);
		INSERT INTO store_theme_settings (id) VALUES (1);
		CREATE TEMP TABLE audit_logs (LIKE public.audit_logs INCLUDING ALL);`)
	if err != nil {
		t.Fatalf("prepare isolated homepage tables: %v", err)
	}

	svc := admin.NewService(pool, nil, "test_secret")
	workspace, err := svc.GetHomepageWorkspace(ctx)
	if err != nil {
		t.Fatalf("get initial homepage workspace: %v", err)
	}
	if workspace.Revision != 0 || workspace.Dirty {
		t.Fatalf("unexpected initial workspace: revision=%d dirty=%v", workspace.Revision, workspace.Dirty)
	}

	draft := workspace.Draft
	draft.Layout.Sections[0], draft.Layout.Sections[1] = draft.Layout.Sections[1], draft.Layout.Sections[0]
	draft.Layout.Sections[1].Title = map[string]string{"zh": "可视化装修测试标题"}
	draft.Layout.Sections[1].CtaHref = "javascript:alert(1)"
	if _, err := svc.SaveHomepageDraft(ctx, admin.SaveHomepageLayoutInput{ExpectedRevision: 0, Revision: draft}); !errors.Is(err, admin.ErrInvalidInput) {
		t.Fatalf("unsafe draft error = %v, want ErrInvalidInput", err)
	}
	draft.Layout.Sections[1].CtaHref = ""

	saved, err := svc.SaveHomepageDraft(ctx, admin.SaveHomepageLayoutInput{ExpectedRevision: 0, Revision: draft})
	if err != nil {
		t.Fatalf("save homepage draft: %v", err)
	}
	if saved.Revision != 1 || !saved.Dirty {
		t.Fatalf("saved workspace revision=%d dirty=%v", saved.Revision, saved.Dirty)
	}
	if saved.Published.Layout.Sections[0].Kind != "hero" {
		t.Fatal("saving a draft changed the published section order")
	}

	if _, err := svc.SaveHomepageDraft(ctx, admin.SaveHomepageLayoutInput{ExpectedRevision: 0, Revision: draft}); !errors.Is(err, admin.ErrConflict) {
		t.Fatalf("stale save error = %v, want ErrConflict", err)
	}

	published, err := svc.PublishHomepage(ctx, admin.SaveHomepageLayoutInput{ExpectedRevision: 1, Revision: draft})
	if err != nil {
		t.Fatalf("publish homepage: %v", err)
	}
	if published.Revision != 2 || published.Dirty {
		t.Fatalf("published workspace revision=%d dirty=%v", published.Revision, published.Dirty)
	}

	publicConfig, err := store.NewService(sqlcgen.New(pool), "zh", "CNY").GetConfig(ctx)
	if err != nil {
		t.Fatalf("read public config: %v", err)
	}
	if publicConfig.Homepage.Sections[0].Kind != "quick_strip" {
		t.Fatalf("public first section = %q, want quick_strip", publicConfig.Homepage.Sections[0].Kind)
	}
	if publicConfig.Homepage.Sections[1].Title["zh"] != "可视化装修测试标题" {
		t.Fatal("published localized override missing from public config")
	}

	changedAgain := published.Draft
	changedAgain.Layout.Footer.ShowPartners = false
	draftAgain, err := svc.SaveHomepageDraft(ctx, admin.SaveHomepageLayoutInput{ExpectedRevision: 2, Revision: changedAgain})
	if err != nil {
		t.Fatalf("save second homepage draft: %v", err)
	}
	reset, err := svc.ResetHomepageDraft(ctx, admin.ResetHomepageLayoutInput{ExpectedRevision: draftAgain.Revision})
	if err != nil {
		t.Fatalf("reset homepage draft: %v", err)
	}
	if reset.Dirty || !reset.Draft.Layout.Footer.ShowPartners {
		t.Fatal("reset did not restore the published footer settings")
	}

	legacy := reset.Published.Theme
	legacy.ShowJournal = false
	legacy.TopbarZh = "更新公告"
	draftWithFooter := reset.Draft
	draftWithFooter.Layout.Footer.ShowContact = false
	if _, err := svc.SaveHomepageDraft(ctx, admin.SaveHomepageLayoutInput{ExpectedRevision: reset.Revision, Revision: draftWithFooter}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.UpdateStorefrontSettings(ctx, legacy); err != nil {
		t.Fatal(err)
	}
	updated, err := svc.GetHomepageWorkspace(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if updated.Published.Theme != legacy || !updated.Published.Layout.Footer.ShowContact || updated.Draft.Layout.Footer.ShowContact || !updated.Dirty {
		t.Fatal("legacy theme update lost the unpublished footer or failed to update the published theme")
	}

	for _, route := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/v1/admin/storefront/homepage"},
		{http.MethodPut, "/v1/admin/storefront/homepage"},
		{http.MethodPost, "/v1/admin/storefront/homepage/publish"},
		{http.MethodPost, "/v1/admin/storefront/homepage/reset"},
	} {
		permissions, matched := auth.RequiredAdminPermissions(route.method, route.path)
		if !matched || len(permissions) == 0 {
			t.Fatalf("RBAC route missing for %s %s", route.method, route.path)
		}
	}
}
