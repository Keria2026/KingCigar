package store

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/king-cigar/backend/internal/modules/media"
)

var (
	homeElementIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}$`)
	accentHexPattern     = regexp.MustCompile(`^#[\da-fA-F]{6}$`)
)

// HeaderNavItem is one ordered top-level entrance in the site-wide navigation.
type HeaderNavItem struct {
	ID        string            `json:"id" doc:"Stable navigation item identifier"`
	Kind      string            `json:"kind" enum:"cigar_menu,origin_menu,brand,link" doc:"Destination type"`
	Enabled   bool              `json:"enabled" doc:"Show this entrance in the storefront"`
	Label     map[string]string `json:"label,omitempty" doc:"Localized navigation label overrides"`
	BrandName string            `json:"brand_name,omitempty" doc:"Brand used to filter the shop"`
	Href      string            `json:"href,omitempty" doc:"Internal path or HTTPS destination for a link"`
}

// HeaderNavigation replaces the built-in menu when supplied. An empty list hides all entrances.
type HeaderNavigation struct {
	OriginMenuConfigured   bool            `json:"origin_menu_configured,omitempty" doc:"An operator has chosen whether to include the origin menu"`
	CatalogLinksConfigured bool            `json:"catalog_links_configured,omitempty" doc:"Navigation has been edited with the sale and new-arrival links available"`
	Items                  []HeaderNavItem `json:"items" nullable:"false" maxItems:"24" doc:"Ordered primary navigation items"`
}

// HeaderCopy contains localized display labels for the header controls.
type HeaderCopy struct {
	Announcement map[string]string `json:"announcement,omitempty"`
	Account      map[string]string `json:"account,omitempty"`
	Tracking     map[string]string `json:"tracking,omitempty"`
	Search       map[string]string `json:"search,omitempty"`
	Wishlist     map[string]string `json:"wishlist,omitempty"`
	Cart         map[string]string `json:"cart,omitempty"`
}

// HomeHeaderSettings controls optional storefront header regions.
type HomeHeaderSettings struct {
	Copy              *HeaderCopy       `json:"copy,omitempty"`
	LogoKey           string            `json:"logo_key,omitempty" doc:"Storefront logo media object key"`
	Navigation        *HeaderNavigation `json:"navigation,omitempty" doc:"Optional custom primary navigation"`
	ShowTopbar        bool              `json:"show_topbar" doc:"Show the announcement utility bar"`
	ShowAccount       bool              `json:"show_account" doc:"Show the account link"`
	ShowOrderTracking bool              `json:"show_order_tracking" doc:"Show the order tracking link"`
	ShowLanguage      bool              `json:"show_language" doc:"Show the language selector"`
	ShowSearch        bool              `json:"show_search" doc:"Show storefront search"`
	ShowWishlist      bool              `json:"show_wishlist" doc:"Show the wishlist link"`
}

// HomeFooterSettings controls site-wide footer content and region visibility.
type HomeFooterSettings struct {
	Contact      *FooterContact           `json:"contact,omitempty"`
	Content      map[string]FooterContent `json:"content,omitempty" doc:"Footer overrides by storefront locale"`
	ShowPartners bool                     `json:"show_partners" doc:"Show the official partner strip"`
	ShowPolicies bool                     `json:"show_policies" doc:"Show brand and policy navigation"`
	ShowContact  bool                     `json:"show_contact" doc:"Show concierge contact details"`
	ShowPayments bool                     `json:"show_payments" doc:"Show payment methods and copyright"`
	About        map[string]string        `json:"about,omitempty" doc:"Optional localized footer about override"`
}

// HomeBannerSlide contains localized overrides for one hero carousel slide.
type HomeBannerSlide struct {
	ID                string            `json:"id" doc:"Stable slide identifier"`
	Enabled           bool              `json:"enabled" doc:"Whether this slide is visible"`
	Badge             map[string]string `json:"badge,omitempty" doc:"Localized badge overrides"`
	Headline          map[string]string `json:"headline,omitempty" doc:"Localized headline overrides"`
	Subheadline       map[string]string `json:"subheadline,omitempty" doc:"Localized subheadline overrides"`
	ImageKey          string            `json:"image_key,omitempty" doc:"Optional replacement media object key"`
	CtaLabel          map[string]string `json:"cta_label,omitempty" doc:"Localized primary button overrides"`
	CtaHref           string            `json:"cta_href,omitempty" doc:"Optional primary button path"`
	SecondaryCtaLabel map[string]string `json:"secondary_cta_label,omitempty" doc:"Localized secondary button overrides"`
	SecondaryCtaHref  string            `json:"secondary_cta_href,omitempty" doc:"Optional secondary button path"`
}

// HomeContentCard customizes one editorial, service or journal card on the homepage.
type HomeContentCard struct {
	Badge    map[string]string `json:"badge,omitempty"`
	Title    map[string]string `json:"title,omitempty"`
	Body     map[string]string `json:"body,omitempty"`
	Href     string            `json:"href,omitempty"`
	ImageKey string            `json:"image_key,omitempty"`
}

// HomeSection describes one sortable, white-listed homepage module.
type HomeSection struct {
	Eyebrow  map[string]string          `json:"eyebrow,omitempty"`
	Cards    map[string]HomeContentCard `json:"cards,omitempty" doc:"Template card overrides by stable ID"`
	ID       string                     `json:"id" doc:"Stable section identifier"`
	Kind     string                     `json:"kind" enum:"hero,quick_strip,editorial,new_products,promotions,categories,value_pillars,reviews,journal,custom" doc:"Homepage renderer type"`
	Enabled  bool                       `json:"enabled" doc:"Whether this section is visible"`
	Title    map[string]string          `json:"title,omitempty" doc:"Optional localized title overrides"`
	Subtitle map[string]string          `json:"subtitle,omitempty" doc:"Optional localized subtitle overrides"`
	Body     map[string]string          `json:"body,omitempty" doc:"Optional localized plain-text body overrides"`
	ImageKey string                     `json:"image_key,omitempty" doc:"Optional custom-section media object key"`
	CtaLabel map[string]string          `json:"cta_label,omitempty" doc:"Optional localized button labels"`
	CtaHref  string                     `json:"cta_href,omitempty" doc:"Optional section button path"`
	Slides   []HomeBannerSlide          `json:"slides,omitempty" doc:"Hero carousel slides"`
}

// HomeLayout is the versioned homepage structure consumed by the storefront renderer.
type HomeLayout struct {
	Version  int                `json:"version" minimum:"1" maximum:"1" doc:"Layout schema version"`
	Header   HomeHeaderSettings `json:"header" doc:"Header visibility settings"`
	Sections []HomeSection      `json:"sections" nullable:"false" doc:"Ordered homepage sections"`
	Footer   HomeFooterSettings `json:"footer" doc:"Footer visibility and content settings"`
}

// HomepageRevision bundles global theme settings with the matching homepage layout.
type HomepageRevision struct {
	Theme  ThemeSettings `json:"theme" doc:"Global visual settings"`
	Layout HomeLayout    `json:"layout" doc:"Homepage structure and content"`
}

// DefaultHomeLayout returns the built-in homepage structure.
func DefaultHomeLayout() HomeLayout {
	return HomeLayout{
		Version: 1,
		Header: HomeHeaderSettings{
			ShowTopbar: true, ShowAccount: true, ShowOrderTracking: true,
			ShowLanguage: true, ShowSearch: true, ShowWishlist: true,
		},
		Sections: []HomeSection{
			{ID: "banner", Kind: "hero", Enabled: true, Slides: []HomeBannerSlide{
				{ID: "sangre-de-toro", Enabled: true},
				{ID: "swiss-vault", Enabled: true},
				{ID: "habanos-intertabak", Enabled: true},
			}},
			{ID: "quick-strip", Kind: "quick_strip", Enabled: true},
			{ID: "editorial", Kind: "editorial", Enabled: true},
			{ID: "new-products", Kind: "new_products", Enabled: true},
			{ID: "promotions", Kind: "promotions", Enabled: true},
			{ID: "categories", Kind: "categories", Enabled: true},
			{ID: "value-pillars", Kind: "value_pillars", Enabled: true},
			{ID: "reviews", Kind: "reviews", Enabled: true},
			{ID: "journal", Kind: "journal", Enabled: true},
		},
		Footer: HomeFooterSettings{
			ShowPartners: true, ShowPolicies: true, ShowContact: true, ShowPayments: true,
		},
	}
}

// DefaultHomepageRevision creates the unpublished built-in revision.
func DefaultHomepageRevision() HomepageRevision {
	return HomepageRevision{Theme: DefaultThemeSettings(), Layout: DefaultHomeLayout()}
}

// ValidateHomepageRevision rejects unknown modules, unsafe links, and malformed localized content.
func ValidateHomepageRevision(revision HomepageRevision) error {
	theme := revision.Theme
	switch theme.ThemePreset {
	case "classic_navy_gold", "midnight_obsidian", "bordeaux_reserve":
	default:
		return fmt.Errorf("unsupported theme preset %q", theme.ThemePreset)
	}
	if !accentHexPattern.MatchString(theme.AccentGoldHex) {
		return fmt.Errorf("accent color must use #RRGGBB")
	}
	if utf8.RuneCountInString(theme.TopbarZh) > 500 || utf8.RuneCountInString(theme.TopbarEn) > 500 || utf8.RuneCountInString(theme.HeroHeadlineOverride) > 300 {
		return fmt.Errorf("theme text exceeds its allowed length")
	}

	layout := revision.Layout
	if layout.Version != 1 || len(layout.Sections) == 0 || len(layout.Sections) > 30 {
		return fmt.Errorf("layout must contain between 1 and 30 sections")
	}
	if err := validateMediaKey(layout.Header.LogoKey); err != nil {
		return err
	}
	if c := layout.Header.Copy; c != nil {
		for _, labels := range []map[string]string{c.Announcement, c.Account, c.Tracking, c.Search, c.Wishlist, c.Cart} {
			if err := validateLocalizedMap(labels, 500); err != nil {
				return err
			}
		}
	}
	if err := validateHeaderNavigation(layout.Header.Navigation); err != nil {
		return err
	}
	if err := validateFooter(layout.Footer); err != nil {
		return err
	}

	sectionIDs := make(map[string]struct{}, len(layout.Sections))
	fixedKinds := make(map[string]struct{}, len(layout.Sections))
	for _, section := range layout.Sections {
		if !homeElementIDPattern.MatchString(section.ID) || section.ID == "header" || section.ID == "footer" {
			return fmt.Errorf("invalid section id %q", section.ID)
		}
		if _, exists := sectionIDs[section.ID]; exists {
			return fmt.Errorf("duplicate section id %q", section.ID)
		}
		sectionIDs[section.ID] = struct{}{}
		if !validSectionKind(section.Kind) {
			return fmt.Errorf("unsupported section kind %q", section.Kind)
		}
		if section.Kind != "custom" {
			if _, exists := fixedKinds[section.Kind]; exists {
				return fmt.Errorf("duplicate section kind %q", section.Kind)
			}
			fixedKinds[section.Kind] = struct{}{}
		}
		if err := validateContentCards(section.Cards); err != nil {
			return err
		}
		for _, localized := range []map[string]string{section.Eyebrow, section.Title, section.Subtitle, section.CtaLabel} {
			if err := validateLocalizedMap(localized, 500); err != nil {
				return err
			}
		}
		if err := validateLocalizedMap(section.Body, 5000); err != nil {
			return err
		}
		if err := validateSafePath(section.CtaHref); err != nil {
			return err
		}
		if err := validateMediaKey(section.ImageKey); err != nil {
			return err
		}
		if section.Kind != "hero" && len(section.Slides) > 0 {
			return fmt.Errorf("slides are only valid on the hero section")
		}
		if len(section.Slides) > 10 {
			return fmt.Errorf("hero supports at most 10 slides")
		}
		slideIDs := make(map[string]struct{}, len(section.Slides))
		for _, slide := range section.Slides {
			if !homeElementIDPattern.MatchString(slide.ID) {
				return fmt.Errorf("invalid slide id %q", slide.ID)
			}
			if _, exists := slideIDs[slide.ID]; exists {
				return fmt.Errorf("duplicate slide id %q", slide.ID)
			}
			slideIDs[slide.ID] = struct{}{}
			for _, localized := range []map[string]string{slide.Badge, slide.Headline, slide.Subheadline, slide.CtaLabel, slide.SecondaryCtaLabel} {
				if err := validateLocalizedMap(localized, 2000); err != nil {
					return err
				}
			}
			if err := validateSafePath(slide.CtaHref); err != nil {
				return err
			}
			if err := validateSafePath(slide.SecondaryCtaHref); err != nil {
				return err
			}
			if err := validateMediaKey(slide.ImageKey); err != nil {
				return err
			}
		}
	}
	return nil
}

func validateContentCards(cards map[string]HomeContentCard) error {
	if len(cards) > 24 {
		return fmt.Errorf("a section supports at most 24 cards")
	}
	for id, card := range cards {
		if !homeElementIDPattern.MatchString(id) {
			return fmt.Errorf("invalid card id %q", id)
		}
		for _, field := range []map[string]string{card.Title, card.Badge} {
			if err := validateLocalizedMap(field, 500); err != nil {
				return err
			}
		}
		if err := validateLocalizedMap(card.Body, 5000); err != nil {
			return err
		}
		if err := validateSafePath(card.Href); err != nil {
			return err
		}
		if err := validateMediaKey(card.ImageKey); err != nil {
			return err
		}
	}
	return nil
}

func validateHeaderNavigation(nav *HeaderNavigation) error {
	if nav == nil {
		return nil
	}
	if nav.Items == nil || len(nav.Items) > 24 {
		return fmt.Errorf("navigation must be a list of at most 24 items")
	}
	ids := make(map[string]bool, len(nav.Items))
	menus := make(map[string]bool)
	for _, item := range nav.Items {
		if !homeElementIDPattern.MatchString(item.ID) || ids[item.ID] {
			return fmt.Errorf("invalid or duplicate navigation id %q", item.ID)
		}
		ids[item.ID] = true
		if err := validateLocalizedMap(item.Label, 160); err != nil {
			return err
		}
		switch item.Kind {
		case "cigar_menu", "origin_menu":
			if menus[item.Kind] {
				return fmt.Errorf("duplicate navigation menu %q", item.Kind)
			}
			menus[item.Kind] = true
		case "brand":
			if strings.TrimSpace(item.BrandName) == "" || utf8.RuneCountInString(item.BrandName) > 80 {
				return fmt.Errorf("invalid navigation brand")
			}
		case "link":
			if item.Href == "" {
				return fmt.Errorf("navigation link requires a destination")
			}
			if err := validateSafePath(item.Href); err != nil {
				return err
			}
			named := false
			for _, name := range item.Label {
				if strings.TrimSpace(name) != "" {
					named = true
					break
				}
			}
			if !named {
				return fmt.Errorf("navigation link requires a label")
			}
		default:
			return fmt.Errorf("unknown navigation type %q", item.Kind)
		}
	}
	return nil
}

func validSectionKind(kind string) bool {
	switch kind {
	case "hero", "quick_strip", "editorial", "new_products", "promotions", "categories", "value_pillars", "reviews", "journal", "custom":
		return true
	default:
		return false
	}
}

func validateLocalizedMap(values map[string]string, maxLength int) error {
	for locale, value := range values {
		switch locale {
		case "zh", "en", "ja", "ko":
		default:
			return fmt.Errorf("unsupported locale %q", locale)
		}
		if utf8.RuneCountInString(value) > maxLength {
			return fmt.Errorf("localized %s text exceeds %d characters", locale, maxLength)
		}
	}
	return nil
}

func validateSafePath(value string) error {
	if value == "" {
		return nil
	}
	if utf8.RuneCountInString(value) > 500 || strings.Contains(value, "\\") || strings.IndexFunc(value, unicode.IsControl) >= 0 {
		return fmt.Errorf("invalid link length or control characters")
	}
	if strings.HasPrefix(value, "/") && !strings.HasPrefix(value, "//") {
		return nil
	}
	if strings.HasPrefix(value, "https://") {
		u, err := url.ParseRequestURI(value)
		if err == nil && u.Hostname() != "" && u.User == nil {
			return nil
		}
	}
	return fmt.Errorf("link %q must be an internal path or HTTPS URL", value)
}

func validateMediaKey(value string) error {
	if value != "" && !media.ValidImageKey(value) {
		return fmt.Errorf("media must be a relative object key")
	}
	return nil
}
