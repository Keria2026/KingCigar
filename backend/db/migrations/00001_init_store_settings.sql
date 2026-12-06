-- +goose Up
-- +goose StatementBegin
CREATE TABLE store_locales (
    code TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX store_locales_single_default_idx
    ON store_locales (is_default)
    WHERE is_default = TRUE;

CREATE TABLE store_currencies (
    code CHAR(3) PRIMARY KEY CHECK (code = UPPER(code)),
    symbol TEXT NOT NULL,
    minor_unit SMALLINT NOT NULL CHECK (minor_unit >= 0 AND minor_unit <= 4),
    exchange_rate_ppm BIGINT NOT NULL CHECK (exchange_rate_ppm > 0),
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX store_currencies_single_default_idx
    ON store_currencies (is_default)
    WHERE is_default = TRUE;

INSERT INTO store_locales (code, label, is_default, is_active) VALUES
    ('zh', '简体中文', TRUE, TRUE),
    ('en', 'English', FALSE, TRUE),
    ('fr', 'Français', FALSE, TRUE),
    ('de', 'Deutsch', FALSE, TRUE);

-- Base prices are denominated in CHF cents (1 CHF = 1,000,000 ppm), defaulting display to CNY for Chinese Haitao shoppers.
INSERT INTO store_currencies (code, symbol, minor_unit, exchange_rate_ppm, is_default, is_active) VALUES
    ('CNY', '¥', 2, 8150000, TRUE, TRUE),
    ('CHF', 'CHF', 2, 1000000, FALSE, TRUE),
    ('USD', '$', 2, 1130000, FALSE, TRUE),
    ('EUR', '€', 2, 1060000, FALSE, TRUE),
    ('HKD', 'HK$', 2, 8800000, FALSE, TRUE);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE IF EXISTS store_currencies;
DROP TABLE IF EXISTS store_locales;
-- +goose StatementEnd
