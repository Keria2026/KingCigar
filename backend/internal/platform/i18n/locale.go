// Package i18n resolves language tags used by the storefront.
package i18n

import "strings"

// NormalizeLocale maps BCP-47 tags onto the storefront's supported zh, en, ja, and ko locale keys.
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
	case "zh", "":
		return "zh"
	default:
		return "zh"
	}
}
