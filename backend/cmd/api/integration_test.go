package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/config"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/testutil"
)

// Deliver into a loopback SMTP conversation, never an external mailbox.
func mailbox(t *testing.T) (int, <-chan string) {
	t.Helper()
	ln, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ln.Close() })
	code := make(chan string, 1)
	go func() {
		defer close(code)
		c, err := ln.Accept()
		if err != nil {
			return
		}
		defer func() { _ = c.Close() }()
		_ = c.SetDeadline(time.Now().Add(10 * time.Second))
		text := bufio.NewScanner(c)
		_, _ = fmt.Fprint(c, "220 mail.test ESMTP\r\n")
		reading := false
		re := regexp.MustCompile("verification code: ([0-9]{6})")
		for text.Scan() {
			line := text.Text()
			switch {
			case reading && line != ".":
				if parts := re.FindStringSubmatch(line); len(parts) == 2 {
					code <- parts[1]
				}
				continue
			case line == "DATA":
				reading = true
				_, _ = fmt.Fprint(c, "354 send\r\n")
			case line == "QUIT":
				_, _ = fmt.Fprint(c, "221 bye\r\n")
				return
			default:
				reading = false
				_, _ = fmt.Fprint(c, "250 OK\r\n")
			}
		}
	}()
	return ln.Addr().(*net.TCPAddr).Port, code
}

const password = "Commerce-test-password-2026"
const webhookKey = "test-webhook-key"

type session struct{ base, token, purchase string }
type object = map[string]any

func (s session) call(t *testing.T, method, path string, body object, want ...int) object {
	t.Helper()
	if method == "POST" && path == "orders" && body["quote_version"] == nil {
		body = maps.Clone(body)
		if (len(want) > 0 && want[0] == 409) || body["currency"] == "ZZZ" {
			body["quote_version"] = strings.Repeat("0", 64)
		} else {
			p := object{"items": body["items"], "discount_code": ""}
			for _, k := range []string{"locale", "currency", "discount_code"} {
				if v, ok := body[k]; ok {
					p[k] = v
				}
			}
			body["quote_version"] = s.call(t, "POST", "cart/quote", p)["quote_version"]
		}
	}
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	if body == nil {
		raw = nil
	}
	req, err := http.NewRequestWithContext(t.Context(), method, s.base+"/v1/"+path, bytes.NewReader(raw))
	if err != nil {
		t.Fatal(err)
	}
	if raw != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if s.token != "" {
		req.Header.Set("Authorization", "Bearer "+s.token)
	}
	if method == "POST" && path == "orders" {
		key := s.purchase
		if key == "" {
			key = uuid.NewString()
		}
		req.Header.Set("Idempotency-Key", key)
	}
	if strings.HasPrefix(path, "payments/webhooks/") {
		req.Header.Set("X-Webhook-Signature", payment.NewHostedDemoProvider(webhookKey).SignPayload(raw))
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	data, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	ok := resp.StatusCode >= 200 && resp.StatusCode < 300
	if len(want) > 0 {
		ok = resp.StatusCode == want[0]
	}
	if !ok {
		t.Fatalf("%s %s HTTP %d, expected %v: %.450s", method, path, resp.StatusCode, want, data)
	}
	if resp.StatusCode >= 400 || len(data) == 0 {
		return nil
	}
	var doc object
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.UseNumber()
	if err := dec.Decode(&doc); err != nil {
		t.Fatalf("decode %s: %v", path, err)
	}
	return doc
}

func (s session) get(t *testing.T, path string) object {
	t.Helper()
	return s.call(t, "GET", path, nil, 200)
}
func (s session) login(t *testing.T, role, email string) session {
	t.Helper()
	result := s.call(t, "POST", "auth/"+role+"/login", object{"email": email, "password": password})
	token, ok := result["token"].(string)
	if !ok || token == "" {
		t.Fatalf("missing token for %s", role)
	}
	return session{base: s.base, token: token}
}

func field(t *testing.T, doc object, key string) string {
	t.Helper()
	if doc[key] == nil {
		keys := make([]string, 0, len(doc))
		for k := range doc {
			keys = append(keys, k)
		}
		t.Fatalf("missing %s from %v", key, keys)
	}
	return fmt.Sprint(doc[key])
}

func TestCommerceAPI(t *testing.T) {
	pool := testutil.MigratedPool(t)
	port, code := mailbox(t)
	storage := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.Header.Get("Authorization"), "AWS4-HMAC-SHA256 ") {
			t.Error("missing signature")
		}
		if r.Method == "HEAD" && r.URL.Path == "/images" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Content-Length", "512")
		if r.Method == "PUT" {
			w.Header().Del("Content-Length")
		}
	}))
	t.Cleanup(storage.Close)
	cfg := config.Config{AppEnv: "development", AuthSecret: "test-only", WebhookSecret: webhookKey, DefaultLocale: "zh", DefaultCurrency: "HKD",
		PrimaryAdminPassword: password, SMTPHost: "127.0.0.1", SMTPPort: port, SMTPFrom: "store@example.test",
		MediaUploads: true, S3Endpoint: storage.URL, S3Bucket: "images", S3Region: "auto", S3AccessKeyID: "test", S3SecretAccessKey: "local-key", MediaCDNBaseURL: storage.URL + "/images"}
	router, err := newHandler(t.Context(), cfg, slog.Default(), pool)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(router)
	t.Cleanup(server.Close)
	public := session{base: server.URL}
	admin := public.login(t, "admin", "admin@cigarharbor.example")
	t.Run("catalog", func(t *testing.T) { exerciseCatalog(t, public, admin) })
	t.Run("catalog filters", func(t *testing.T) { exerciseCatalogFilters(t, public) })
	t.Run("sales rank", func(t *testing.T) { exerciseSalesRank(t, public, admin) })
	t.Run("customer", func(t *testing.T) { exerciseCustomer(t, public, admin, code) })
	t.Run("operations", func(t *testing.T) { exerciseOperations(t, public, admin) })
	t.Run("boundaries", func(t *testing.T) { exerciseBoundaries(t, public, admin) })
	t.Run("coupon reservation", func(t *testing.T) {
		coupon := object{"code": "ONCE", "title": "One use", "discount_type": "fixed_hkd_minor", "value_int": 300, "min_order_hkd_minor": 0, "max_uses": 1, "is_automatic": false, "status": "active"}
		first := admin.call(t, "POST", "admin/discounts", coupon)
		body := checkoutBody(t, public)
		body["discount_code"] = "once"
		number := field(t, public.call(t, "POST", "orders", body), "order_number")
		public.call(t, "POST", "orders", body, 422)

		// Reusing a code must never release the replacement coupon.
		coupon["code"] = "RENAMED"
		admin.call(t, "PATCH", "admin/discounts/"+field(t, first, "id"), coupon)
		coupon["code"] = "ONCE"
		admin.call(t, "POST", "admin/discounts", coupon)
		replacement := field(t, public.call(t, "POST", "orders", body), "order_number")
		admin.call(t, "PATCH", "admin/orders/"+number, object{"status": "cancelled", "note": "Unpaid"})
		public.call(t, "POST", "orders", body, 422)
		body["discount_code"] = "RENAMED"
		public.call(t, "POST", "orders", body)
		if _, err := pool.Exec(t.Context(), "UPDATE orders SET expires_at=NOW()-INTERVAL '1 minute' WHERE order_number=$1", replacement); err != nil {
			t.Fatal(err)
		}
		worker := order.NewCancelExpiredOrderWorker(pool, nil)
		for _, want := range []bool{true, false} {
			if cancelled, err := worker.CancelIfExpired(t.Context(), replacement); err != nil || cancelled != want {
				t.Fatalf("expired coupon order cancelled=%t want %t: %v", cancelled, want, err)
			}
		}
		body["discount_code"] = "ONCE"
		public.call(t, "POST", "orders", body)
		public.call(t, "POST", "orders", body, 422)
	})
	t.Run("pricing changes and recovered receipts", func(t *testing.T) {
		shop := public
		shop.purchase = uuid.NewString()
		body := checkoutBody(t, shop)
		sku := body["items"].([]object)[0]["sku_id"]
		quote := object{"items": body["items"], "discount_code": "", "currency": "HKD", "locale": "zh"}
		body["quote_version"] = shop.call(t, "POST", "cart/quote", quote)["quote_version"]
		var before, after int
		if err := pool.QueryRow(t.Context(), "UPDATE product_skus SET base_price_hkd_minor=base_price_hkd_minor+20000, compare_at_hkd_minor=compare_at_hkd_minor+20000 WHERE id=$1 RETURNING available_stock", sku).Scan(&before); err != nil {
			t.Fatal(err)
		}
		secret := uuid.NewString()
		body["receipt_key"] = secret
		shop.call(t, "POST", "orders", body, 412)
		shop.call(t, "POST", "orders/lookup", object{"receipt_key": secret}, 404)
		fresh := shop.call(t, "POST", "cart/quote", quote)
		body["quote_version"] = fresh["quote_version"]
		created := shop.call(t, "POST", "orders", body)
		second := uuid.NewString()
		body["receipt_key"] = second
		retry := shop.call(t, "POST", "orders", body)
		if retry["order_number"] != created["order_number"] || retry["total_minor"] != fresh["total_minor"] {
			t.Fatal("retry created another order or returned wrong total")
		}
		for _, key := range []string{secret, second} {
			found := shop.call(t, "POST", "orders/lookup", object{"receipt_key": key})
			if found["order_number"] != created["order_number"] {
				t.Fatal("missing receipt")
			}
		}
		shop.call(t, "POST", "orders/lookup", object{"order_number": created["order_number"]}, 404)
		shop.call(t, "POST", "orders/lookup", object{"order_number": "KC-invalid", "receipt_key": second}, 404)
		shop.call(t, "POST", "orders/lookup", object{"order_number": created["order_number"], "email": body["customer_email"]})
		if _, err := pool.Exec(t.Context(), "UPDATE checkout_receipts SET expires_at=now() WHERE order_id=(SELECT id FROM orders WHERE order_number=$1)", created["order_number"]); err != nil {
			t.Fatal(err)
		}
		shop.call(t, "POST", "orders/lookup", object{"receipt_key": secret}, 404)
		if err := pool.QueryRow(t.Context(), "UPDATE product_skus SET base_price_hkd_minor=base_price_hkd_minor-20000, compare_at_hkd_minor=compare_at_hkd_minor-20000 WHERE id=$1 RETURNING available_stock", sku).Scan(&after); err != nil || after != before-1 {
			t.Fatalf("stock %d -> %d: %v", before, after, err)
		}
	})
	t.Run("late receipts", func(t *testing.T) { exerciseLatePayments(t, pool, public, admin) })
	t.Run("no configured checkout", func(t *testing.T) {
		if _, err := pool.Exec(t.Context(), "UPDATE payment_providers SET is_active=false"); err != nil {
			t.Fatal(err)
		}
		if summary := public.get(t, "store/config")["active_payment_provider"]; summary != nil {
			t.Fatalf("advertised disabled provider: %v", summary)
		}
		public.call(t, "POST", "orders", checkoutBody(t, public), 503)
	})
}

func checkoutBody(t *testing.T, public session) object {
	t.Helper()
	sku := public.get(t, "products/oliva-serie-v-melanio-no-4")["sku"].(object)
	return object{"currency": "HKD", "channel_code": "online_store", "shipping_country": "CN", "locale": "zh", "shipping_preference": "standard_sealed", "order_note": "", "discount_code": "", "referral_code": "", "customer_email": "shop@example.test", "customer_name": "Buyer", "customer_phone": "12345678", "shipping_state": "广东", "shipping_city": "深圳", "shipping_address_line1": "南山路 1 号", "shipping_postal_code": "518000", "items": []object{{"sku_id": sku["id"], "quantity": 1, "bundle_qty": 1}}}
}
