package store

import (
	"fmt"
	"net/mail"
	"strings"
	"unicode/utf8"
)

// FooterContact contains contact details shared by all storefront languages.
type FooterContact struct {
	Address   *string `json:"address,omitempty" maxLength:"500"`
	Warehouse *string `json:"warehouse,omitempty" maxLength:"500"`
	Email     *string `json:"email,omitempty" maxLength:"500"`
	Wechat    *string `json:"wechat,omitempty" maxLength:"500"`
}

// FooterPartner is one displayed partner and its description.
type FooterPartner struct {
	ID       string `json:"id"`
	Name     string `json:"name" minLength:"1" maxLength:"160"`
	Subtitle string `json:"subtitle" maxLength:"300"`
}

// FooterPolicy is one localized policy navigation link.
type FooterPolicy struct {
	ID    string `json:"id"`
	Label string `json:"label" minLength:"1" maxLength:"160"`
	Href  string `json:"href" minLength:"1" maxLength:"500"`
}

// FooterPayment describes a payment badge displayed in the footer.
type FooterPayment struct {
	ID    string `json:"id"`
	Label string `json:"label" minLength:"1" maxLength:"160"`
	Color string `json:"color" pattern:"^#[0-9A-Fa-f]{6}$"`
}

// FooterContent provides localized text and lists. Omitted fields use the built-in content.
type FooterContent struct {
	PartnerHeading *string          `json:"partnerHeading,omitempty" maxLength:"500"`
	AboutHeading   *string          `json:"aboutHeading,omitempty" maxLength:"500"`
	AgeWarning     *string          `json:"ageWarning,omitempty" maxLength:"500"`
	BrandHeading   *string          `json:"brandHeading,omitempty" maxLength:"500"`
	HaitaoHeading  *string          `json:"haitaoHeading,omitempty" maxLength:"500"`
	ContactHeading *string          `json:"contactHeading,omitempty" maxLength:"500"`
	AddressLabel   *string          `json:"addressLabel,omitempty" maxLength:"500"`
	VaultLabel     *string          `json:"vaultLabel,omitempty" maxLength:"500"`
	EmailLabel     *string          `json:"emailLabel,omitempty" maxLength:"500"`
	WechatLabel    *string          `json:"wechatLabel,omitempty" maxLength:"500"`
	PaymentHeading *string          `json:"paymentHeading,omitempty" maxLength:"500"`
	Copyright      *string          `json:"copyright,omitempty" maxLength:"500"`
	Partners       *[]FooterPartner `json:"partners,omitempty" maxItems:"24"`
	Policies       *[]FooterPolicy  `json:"policies,omitempty" maxItems:"24"`
	Payments       *[]FooterPayment `json:"payments,omitempty" maxItems:"24"`
}

func validateFooter(footer HomeFooterSettings) error {
	if err := validateLocalizedMap(footer.About, 2000); err != nil {
		return err
	}
	if c := footer.Contact; c != nil {
		for _, v := range []*string{c.Address, c.Warehouse, c.Email, c.Wechat} {
			if v != nil && utf8.RuneCountInString(*v) > 500 {
				return fmt.Errorf("footer contact exceeds 500 characters")
			}
		}
		if c.Email != nil && *c.Email != "" {
			addr, err := mail.ParseAddress(*c.Email)
			if err != nil || addr.Address != *c.Email {
				return fmt.Errorf("invalid footer contact email")
			}
		}
	}
	for locale, c := range footer.Content {
		switch locale {
		case "zh", "en", "ja", "ko":
		default:
			return fmt.Errorf("unsupported footer locale %q", locale)
		}
		for _, v := range []*string{c.PartnerHeading, c.AboutHeading, c.AgeWarning, c.BrandHeading, c.HaitaoHeading, c.ContactHeading, c.AddressLabel, c.VaultLabel, c.EmailLabel, c.WechatLabel, c.PaymentHeading, c.Copyright} {
			if v != nil && utf8.RuneCountInString(*v) > 500 {
				return fmt.Errorf("footer text exceeds 500 characters")
			}
		}
		if c.Partners != nil {
			ids := map[string]bool{}
			for _, p := range *c.Partners {
				if !validFooterItem(ids, p.ID, p.Name) || utf8.RuneCountInString(p.Subtitle) > 300 {
					return fmt.Errorf("invalid footer partner")
				}
			}
		}
		if c.Policies != nil {
			ids := map[string]bool{}
			for _, p := range *c.Policies {
				if !validFooterItem(ids, p.ID, p.Label) || p.Href == "" {
					return fmt.Errorf("invalid footer policy")
				}
				if err := validateSafePath(p.Href); err != nil {
					return err
				}
			}
		}
		if c.Payments != nil {
			ids := map[string]bool{}
			for _, p := range *c.Payments {
				if !validFooterItem(ids, p.ID, p.Label) || !accentHexPattern.MatchString(p.Color) {
					return fmt.Errorf("invalid footer payment badge")
				}
			}
		}
	}
	return nil
}

func validFooterItem(ids map[string]bool, id, label string) bool {
	if len(ids) >= 24 || !homeElementIDPattern.MatchString(id) || ids[id] || strings.TrimSpace(label) == "" || utf8.RuneCountInString(label) > 160 {
		return false
	}
	ids[id] = true
	return true
}
