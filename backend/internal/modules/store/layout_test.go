package store_test

import (
	"testing"

	"github.com/king-cigar/backend/internal/modules/store"
)

func TestDefaultHomepageRevisionIsValid(t *testing.T) {
	revision := store.DefaultHomepageRevision(store.DefaultThemeSettings())
	if err := store.ValidateHomepageRevision(revision); err != nil {
		t.Fatalf("default homepage revision is invalid: %v", err)
	}
	if len(revision.Layout.Sections) != 9 {
		t.Fatalf("default section count = %d, want 9", len(revision.Layout.Sections))
	}
	if len(revision.Layout.Sections[0].Slides) != 3 {
		t.Fatalf("default hero slide count = %d, want 3", len(revision.Layout.Sections[0].Slides))
	}
}

func TestHomepageRevisionValidationRejectsUnsafeOrAmbiguousContent(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(*store.HomepageRevision)
	}{
		{
			name: "unknown section kind",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[0].Kind = "unsafe_html"
			},
		},
		{
			name: "invalid template card destination",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[1].Cards = map[string]store.HomeContentCard{"service-1": {Href: "//invalid.example"}}
			},
		},
		{
			name: "invalid template card locale",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[1].Cards = map[string]store.HomeContentCard{"service-1": {Title: map[string]string{"xx": "Title"}}}
			},
		},
		{
			name:   "invalid logo object key",
			mutate: func(revision *store.HomepageRevision) { revision.Layout.Header.LogoKey = "../logo.png" },
		},
		{
			name: "unsafe footer policy",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Footer.Content = map[string]store.FooterContent{"zh": {Policies: &[]store.FooterPolicy{{ID: "track", Label: "订单", Href: "//other.example"}}}}
			},
		},
		{
			name: "invalid footer email",
			mutate: func(revision *store.HomepageRevision) {
				email := "not an address"
				revision.Layout.Footer.Contact = &store.FooterContact{Email: &email}
			},
		},
		{
			name: "javascript CTA",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[2].CtaHref = "javascript:alert(1)"
			},
		},
		{
			name: "duplicate section id",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[1].ID = revision.Layout.Sections[0].ID
			},
		},
		{
			name: "unsupported locale",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[2].Title = map[string]string{"fr": "Bonjour"}
			},
		},
		{
			name: "invalid accent",
			mutate: func(revision *store.HomepageRevision) {
				revision.Theme.AccentGoldHex = "red"
			},
		},
		{
			name: "slides outside hero",
			mutate: func(revision *store.HomepageRevision) {
				revision.Layout.Sections[1].Slides = []store.HomeBannerSlide{{ID: "unexpected", Enabled: true}}
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			revision := store.DefaultHomepageRevision(store.DefaultThemeSettings())
			tt.mutate(&revision)
			if err := store.ValidateHomepageRevision(revision); err == nil {
				t.Fatal("expected validation error, got nil")
			}
		})
	}
}

func TestHomepageHeaderNavigation(t *testing.T) {
	menu := store.HeaderNavItem{ID: "cigars", Kind: "cigar_menu", Enabled: true}
	link := store.HeaderNavItem{ID: "journal", Kind: "link", Href: "/blog", Label: map[string]string{"zh": "资讯"}}
	brand := store.HeaderNavItem{ID: "brand", Kind: "brand", BrandName: "限量_2026"}
	tests := []struct {
		name  string
		items []store.HeaderNavItem
		valid bool
	}{
		{"empty navigation", []store.HeaderNavItem{}, true},
		{"menu links and brand names", []store.HeaderNavItem{menu, link, brand}, true},
		{"duplicate IDs", []store.HeaderNavItem{link, link}, false},
		{"duplicate dropdowns", []store.HeaderNavItem{menu, {ID: "more", Kind: "cigar_menu"}}, false},
		{"missing brand", []store.HeaderNavItem{{ID: "more", Kind: "brand"}}, false},
		{"blank brand name", []store.HeaderNavItem{{ID: "more", Kind: "brand", BrandName: " "}}, false},
		{"link without name", []store.HeaderNavItem{{ID: "more", Kind: "link", Href: "/shop"}}, false},
		{"unsupported link scheme", []store.HeaderNavItem{{ID: "more", Kind: "link", Href: "data:text/plain,hello", Label: link.Label}}, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			revision := store.DefaultHomepageRevision(store.DefaultThemeSettings())
			revision.Layout.Header.Navigation = &store.HeaderNavigation{Items: tt.items}
			if err := store.ValidateHomepageRevision(revision); (err == nil) != tt.valid {
				t.Fatalf("ValidateHomepageRevision() error = %v, want valid = %t", err, tt.valid)
			}
		})
	}
}
