// Package i18n resolves language tags used by the storefront.
package i18n

import "strings"

// NormalizeLocale maps BCP-47 tags such as "zh-CN" or "fr-FR" onto supported storefront locale keys.
func NormalizeLocale(raw string) string {
	cleaned := strings.ToLower(strings.TrimSpace(raw))
	language, _, _ := strings.Cut(cleaned, "-")
	switch language {
	case "en":
		return "en"
	case "ja":
		return "ja"
	case "ko":
		return "ko"
	case "fr":
		return "fr"
	case "de":
		return "de"
	case "zh", "":
		return "zh"
	default:
		return "zh"
	}
}
