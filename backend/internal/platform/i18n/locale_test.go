package i18n_test

import (
	"testing"

	"github.com/king-cigar/backend/internal/platform/i18n"
)

func TestNormalizeLocale(t *testing.T) {
	t.Parallel()

	cases := []struct {
		in   string
		want string
	}{
		{"zh", "zh"},
		{"zh-CN", "zh"},
		{"zh-Hans", "zh"},
		{"en-US", "en"},
		{"fr-FR", "fr"},
		{"de-CH", "de"},
		{"", "zh"},
		{"ja-JP", "ja"},
		{"ko-KR", "ko"},
		{"es-ES", "zh"},
	}

	for _, tc := range cases {
		t.Run(tc.in, func(t *testing.T) {
			t.Parallel()
			if got := i18n.NormalizeLocale(tc.in); got != tc.want {
				t.Fatalf("NormalizeLocale(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}
