package admin

import (
	"context"
	"math"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// CatalogBrand contains the operator's origin annotation and descriptive tags.
type CatalogBrand struct {
	Name   string   `json:"name" minLength:"1" maxLength:"80"`
	NameZh string   `json:"name_zh" maxLength:"80"`
	NameEn string   `json:"name_en" maxLength:"80"`
	Origin string   `json:"origin,omitempty" maxLength:"100"`
	Tags   []string `json:"tags,omitempty" maxItems:"24"`
}
type catalogBrandList struct {
	Body struct {
		Brands  []CatalogBrand              `json:"brands" nullable:"false"`
		Origins []catalog.StoreSearchOrigin `json:"origins,omitempty" doc:"Localized active SKU counts by brand origin for the storefront directory"`
	}
}

// BrandDetails holds the editable bilingual names and storefront labels.
type BrandDetails struct {
	NameZh string   `json:"name_zh" minLength:"1" maxLength:"80"`
	NameEn string   `json:"name_en" minLength:"1" maxLength:"80"`
	Origin string   `json:"origin,omitempty" maxLength:"100"`
	Tags   []string `json:"tags,omitempty" maxItems:"24"`
}
type updateBrandDetails struct {
	Name string `json:"name" minLength:"1" maxLength:"80" doc:"Stable key of the existing brand"`
	BrandDetails
}

func (h *Handler) registerBrandRoutes(api huma.API) {
	for _, route := range []struct {
		id, path string
		public   bool
	}{{"list-catalog-brands", "/v1/admin/brands", false}, {"list-store-brands", "/v1/brands", true}} {
		huma.Register(api, huma.Operation{OperationID: route.id, Method: http.MethodGet, Path: route.path}, func(ctx context.Context, in *struct {
			Locale string `query:"locale" doc:"Request the storefront origin directory in this locale"`
		}) (*catalogBrandList, error) {
			out := &catalogBrandList{}
			out.Body.Brands = []CatalogBrand{}
			if h.svc.pool == nil {
				return out, nil
			}
			q := sqlcgen.New(h.svc.pool)
			list := q.ListCatalogBrands
			if route.public {
				list = q.ListStoreBrands
				if in.Locale != "" {
					origins, err := q.CountActiveSKUsByOrigin(ctx, sqlcgen.CountActiveSKUsByOriginParams{
						Locale: i18n.NormalizeLocale(in.Locale), RowLimit: math.MaxInt32,
					})
					if err != nil {
						return nil, huma.Error500InternalServerError("could not list origins")
					}
					for _, row := range origins {
						out.Body.Origins = append(out.Body.Origins, catalog.StoreSearchOrigin{
							Code: row.OriginCountry, Label: row.Label, ProductCount: row.SkuCount,
						})
					}
				}
			}
			rows, err := list(ctx)
			if err != nil {
				return nil, huma.Error500InternalServerError("could not list brands")
			}
			for _, row := range rows {
				out.Body.Brands = append(out.Body.Brands, CatalogBrand{Name: row.Name, NameZh: row.NameZh, NameEn: row.NameEn, Origin: row.Origin, Tags: row.Tags})
			}
			return out, nil
		})
	}
	huma.Register(api, huma.Operation{OperationID: "create-catalog-brand", Method: http.MethodPost, Path: "/v1/admin/brands"}, func(ctx context.Context, in *struct{ Body BrandDetails }) (*struct{}, error) {
		return h.saveBrand(ctx, "", in.Body)
	})
	huma.Register(api, huma.Operation{OperationID: "update-catalog-brand-labels", Method: http.MethodPatch, Path: "/v1/admin/brands"}, func(ctx context.Context, in *struct{ Body updateBrandDetails }) (*struct{}, error) {
		if strings.TrimSpace(in.Body.Name) == "" {
			return nil, huma.Error422UnprocessableEntity("brand key is required")
		}
		return h.saveBrand(ctx, in.Body.Name, in.Body.BrandDetails)
	})
}

func (h *Handler) saveBrand(ctx context.Context, key string, brand BrandDetails) (*struct{}, error) {
	zh, en := strings.TrimSpace(brand.NameZh), strings.TrimSpace(brand.NameEn)
	if zh == "" || en == "" {
		return nil, huma.Error422UnprocessableEntity("中文名和英文名均为必填项")
	}
	origin := strings.TrimSpace(brand.Origin)
	tags := make([]string, 0, len(brand.Tags))
	seen := map[string]bool{}
	for _, raw := range brand.Tags {
		tag := strings.TrimSpace(raw)
		if len([]rune(tag)) > 60 {
			return nil, huma.Error422UnprocessableEntity("tag exceeds 60 characters")
		}
		key := strings.ToLower(tag)
		if tag != "" && !seen[key] {
			tags = append(tags, tag)
			seen[key] = true
		}
	}
	if h.svc.pool == nil {
		return nil, huma.Error503ServiceUnavailable("database unavailable")
	}
	q := sqlcgen.New(h.svc.pool)
	if key != "" {
		count, err := q.UpdateCatalogBrandLabels(ctx, sqlcgen.UpdateCatalogBrandLabelsParams{Name: key, NameZh: zh, NameEn: en, Origin: origin, Tags: tags})
		if err != nil {
			return nil, huma.Error500InternalServerError("could not update brand")
		}
		if count == 0 {
			return nil, huma.Error404NotFound("brand not found")
		}
	} else if err := q.CreateCatalogBrand(ctx, sqlcgen.CreateCatalogBrandParams{Name: en, NameZh: zh, NameEn: en, Origin: origin, Tags: tags}); err != nil {
		if isUniqueViolation(err) {
			return nil, huma.Error409Conflict("brand already exists")
		}
		return nil, huma.Error500InternalServerError("could not create brand")
	}
	return nil, nil
}
