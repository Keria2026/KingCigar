package store_test

import (
	"strings"
	"testing"

	"github.com/king-cigar/backend/internal/modules/store"
)

func TestDefaultHomepageRevisionIsValid(t *testing.T) {
	revision := store.DefaultHomepageRevision()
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
			revision := store.DefaultHomepageRevision()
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
		{"brand and origin menus", []store.HeaderNavItem{menu, {ID: "origins", Kind: "origin_menu"}}, true},
		{"duplicate origin menus", []store.HeaderNavItem{{ID: "origins", Kind: "origin_menu"}, {ID: "more", Kind: "origin_menu"}}, false},
		{"duplicate dropdowns", []store.HeaderNavItem{menu, {ID: "more", Kind: "cigar_menu"}}, false},
		{"missing brand", []store.HeaderNavItem{{ID: "more", Kind: "brand"}}, false},
		{"blank brand name", []store.HeaderNavItem{{ID: "more", Kind: "brand", BrandName: " "}}, false},
		{"link without name", []store.HeaderNavItem{{ID: "more", Kind: "link", Href: "/shop"}}, false},
		{"unsupported link scheme", []store.HeaderNavItem{{ID: "more", Kind: "link", Href: "data:text/plain,hello", Label: link.Label}}, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			revision := store.DefaultHomepageRevision()
			revision.Layout.Header.Navigation = &store.HeaderNavigation{Items: tt.items}
			if err := store.ValidateHomepageRevision(revision); (err == nil) != tt.valid {
				t.Fatalf("ValidateHomepageRevision() error = %v, want valid = %t", err, tt.valid)
			}
		})
	}
}

func TestHomepageLocalizedLimits(t *testing.T) {
	revision := store.DefaultHomepageRevision()
	label := strings.Repeat("茄", 500)
	revision.Theme.TopbarZh = label
	revision.Theme.HeroHeadlineOverride = strings.Repeat("仓", 300)
	revision.Layout.Header.Copy = &store.HeaderCopy{Cart: map[string]string{"zh": label}}
	revision.Layout.Header.LogoKey = "brand/cigar-wharf-logo.png"
	revision.Layout.Footer.About = map[string]string{"zh": strings.Repeat("新", 2000)}
	revision.Layout.Sections[1].CtaHref = "https://shop.example.test/zh"
	revision.Layout.Sections[1].ImageKey = "uploads/storefront/photo.webp"
	revision.Layout.Sections[1].Body = map[string]string{"ja": strings.Repeat("日", 5000)}
	revision.Layout.Sections[1].Cards = map[string]store.HomeContentCard{"cust": {Title: map[string]string{"zh": label}}}
	if err := store.ValidateHomepageRevision(revision); err != nil {
		t.Errorf("valid multi-byte content at the limit: %v", err)
	}
}

func TestRejectInvalidHomepageEdits(t *testing.T) {
	long := strings.Repeat("商", 501)
	for name, mutate := range map[string]func(*store.HomepageRevision){
		"unknown theme": func(r *store.HomepageRevision) { r.Theme.ThemePreset = "none" },
		"long headline": func(r *store.HomepageRevision) { r.Theme.HeroHeadlineOverride = long },
		"empty layout":  func(r *store.HomepageRevision) { r.Layout.Sections = nil },
		"invalid copy": func(r *store.HomepageRevision) {
			r.Layout.Header.Copy = &store.HeaderCopy{Announcement: map[string]string{"zh": long}}
		},
		"reserved ID":       func(r *store.HomepageRevision) { r.Layout.Sections[1].ID = "header" },
		"duplicate section": func(r *store.HomepageRevision) { r.Layout.Sections[1].Kind = "hero" },
		"overlong text": func(r *store.HomepageRevision) {
			r.Layout.Sections[1].Body = map[string]string{"en": strings.Repeat("a", 5001)}
		},
		"external media":     func(r *store.HomepageRevision) { r.Layout.Sections[1].ImageKey = "https://example.test/banner.jpg" },
		"noncanonical media": func(r *store.HomepageRevision) { r.Layout.Header.LogoKey = "brand//logo.png" },
		"absolute media":     func(r *store.HomepageRevision) { r.Layout.Header.LogoKey = "/brand/logo.png" },
		"too many slides":    func(r *store.HomepageRevision) { r.Layout.Sections[0].Slides = make([]store.HomeBannerSlide, 11) },
		"invalid slide":      func(r *store.HomepageRevision) { r.Layout.Sections[0].Slides[0].ID = "bad id" },
		"duplicate slide":    func(r *store.HomepageRevision) { r.Layout.Sections[0].Slides[0].ID = r.Layout.Sections[0].Slides[1].ID },
		"slide language":     func(r *store.HomepageRevision) { r.Layout.Sections[0].Slides[0].Badge = map[string]string{"fr": "ok"} },
		"slide link":         func(r *store.HomepageRevision) { r.Layout.Sections[0].Slides[0].CtaHref = "/bad\nlink" },
		"slide secondary link": func(r *store.HomepageRevision) {
			r.Layout.Sections[0].Slides[0].SecondaryCtaHref = "https://user@example.test/path"
		},
		"slide media": func(r *store.HomepageRevision) { r.Layout.Sections[0].Slides[0].ImageKey = "uploads/./img.webp" },
		"bad card":    func(r *store.HomepageRevision) { r.Layout.Sections[1].Cards = map[string]store.HomeContentCard{"": {}} },
		"card text": func(r *store.HomepageRevision) {
			r.Layout.Sections[1].Cards = map[string]store.HomeContentCard{"shop": {Body: map[string]string{"jp": "text"}}}
		},
		"card media": func(r *store.HomepageRevision) {
			r.Layout.Sections[1].Cards = map[string]store.HomeContentCard{"shop": {ImageKey: "uploads/image.png?ref=1"}}
		},
		"footer language": func(r *store.HomepageRevision) { r.Layout.Footer.Content = map[string]store.FooterContent{"fr": {}} },
		"footer address":  func(r *store.HomepageRevision) { r.Layout.Footer.Contact = &store.FooterContact{Address: &long} },
		"footer copy": func(r *store.HomepageRevision) {
			r.Layout.Footer.Content = map[string]store.FooterContent{"zh": {Copyright: &long}}
		},
		"partner IDs": func(r *store.HomepageRevision) {
			r.Layout.Footer.Content = map[string]store.FooterContent{"zh": {Partners: &[]store.FooterPartner{{ID: "same", Name: "A"}, {ID: "same", Name: "B"}}}}
		},
		"footer color": func(r *store.HomepageRevision) {
			r.Layout.Footer.Content = map[string]store.FooterContent{"zh": {Payments: &[]store.FooterPayment{{ID: "visa", Label: "Card", Color: "red"}}}}
		},
		"missing policy": func(r *store.HomepageRevision) {
			r.Layout.Footer.Content = map[string]store.FooterContent{"zh": {Policies: &[]store.FooterPolicy{{ID: "orders", Label: "Details"}}}}
		},
	} {
		t.Run(name, func(t *testing.T) {
			rev := store.DefaultHomepageRevision()
			mutate(&rev)
			if err := store.ValidateHomepageRevision(rev); err == nil {
				t.Fatal("accepted invalid edit")
			}
		})
	}
}
