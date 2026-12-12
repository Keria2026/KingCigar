package main

import (
	"log/slog"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/king-cigar/backend/internal/modules/order"
)

func exerciseLatePayments(t *testing.T, pool *pgxpool.Pool, shop, admin session) {
	worker := order.NewCancelExpiredOrderWorker(pool, slog.Default())
	for _, mode := range []string{"held", "released", "sold out", "manual cancellation"} {
		t.Run(mode, func(t *testing.T) {
			ctx := t.Context()
			body := checkoutBody(t, shop)
			id := body["items"].([]object)[0]["sku_id"]
			number := field(t, shop.call(t, "POST", "orders", body), "order_number")
			path := "admin/orders/" + number
			if _, err := pool.Exec(ctx, "UPDATE orders SET created_at=now()-interval '40 minutes',expires_at=now()-interval '10 minutes' WHERE order_number=$1", number); err != nil {
				t.Fatal(err)
			}
			confirm := object{"status": "paid", "note": "verified"}
			admin.call(t, "PATCH", path, confirm, 409)
			if mode == "manual cancellation" {
				admin.call(t, "PATCH", path, object{"status": "cancelled", "note": "buyer cancelled"})
				confirm["received_at"] = time.Now().UTC().Add(-time.Minute)
				admin.call(t, "PATCH", path, confirm, 409)
				return
			}
			shop.call(t, "POST", "orders/"+number+"/demo-confirm", object{"email": body["customer_email"]}, 409)
			shop.call(t, "POST", "payments/webhooks/hosted_demo", object{"event_id": "late-" + number, "order_number": number, "event_type": "payment.succeeded"})
			detail := admin.get(t, path)
			if detail["status"] != "pending_payment" || detail["payment_reported"] != true {
				t.Fatal("late transfer was not held for review")
			}
			var held int
			if err := pool.QueryRow(ctx, "SELECT available_stock FROM product_skus WHERE id=$1", id).Scan(&held); err != nil {
				t.Fatal(err)
			}
			if mode != "held" {
				if ok, err := worker.CancelIfExpired(ctx, number); err != nil || !ok {
					t.Fatalf("release: %v %v", ok, err)
				}
				admin.call(t, "PATCH", path, confirm, 409)
				admin.call(t, "DELETE", path, nil, 409)
			}
			for _, bad := range []time.Duration{-time.Hour, time.Hour} {
				confirm["received_at"] = time.Now().UTC().Add(bad)
				admin.call(t, "PATCH", path, confirm, 422)
			}
			confirm["received_at"] = time.Now().UTC().Add(-time.Minute)
			if mode == "sold out" {
				if _, err := pool.Exec(ctx, "UPDATE product_skus SET available_stock=0 WHERE id=$1", id); err != nil {
					t.Fatal(err)
				}
				admin.call(t, "PATCH", path, confirm, 409)
				if detail := admin.get(t, path); detail["status"] != "cancelled" || detail["received_at"] != nil {
					t.Fatal("out-of-stock receipt was applied")
				}
				if _, err := pool.Exec(ctx, "UPDATE product_skus SET available_stock=$2 WHERE id=$1", id, held+1); err != nil {
					t.Fatal(err)
				}
			}
			for range 2 {
				got := admin.call(t, "PATCH", path, confirm)
				if got["status"] != "paid" || got["verified_by"] != "admin@cigarharbor.example" || got["received_at"] == nil || got["payment_reported"] != false {
					t.Fatal("receipt not recorded")
				}
			}
			if ok, err := worker.CancelIfExpired(ctx, number); err != nil || ok {
				t.Fatalf("released paid order: %v %v", ok, err)
			}
			var remaining int
			if err := pool.QueryRow(ctx, "SELECT available_stock FROM product_skus WHERE id=$1", id).Scan(&remaining); err != nil || remaining != held {
				t.Fatalf("stock: %d want %d, %v", remaining, held, err)
			}
		})
	}
}

func exerciseReturnFulfillment(t *testing.T, buyer, admin session, input object) {
	for _, kind := range []string{"refund", "exchange"} {
		t.Run(kind, func(t *testing.T) {
			stock := func() string {
				return field(t, buyer.get(t, "products/oliva-serie-v-melanio-no-4")["sku"].(object), "available_stock")
			}
			before := stock()
			number := field(t, buyer.call(t, "POST", "orders", input), "order_number")
			buyer.call(t, "POST", "orders/"+number+"/demo-confirm", object{"email": input["customer_email"]})
			after := stock()
			path := "admin/orders/" + number
			move := func(to string, want ...int) {
				admin.call(t, "PATCH", path, object{"status": to, "note": "fulfillment"}, want...)
			}
			move("processing")
			ticketPath := "customer/orders/" + number + "/returns"
			ticket := buyer.call(t, "POST", ticketPath, object{"return_type": kind, "reason": "damaged on arrival"})
			rma := "admin/returns/" + field(t, ticket, "id")
			in := object{"restock_items": true, "admin_note": "checked", "status": "approved"}
			admin.call(t, "PATCH", rma, in)
			in["status"] = "completed"
			if kind == "refund" {
				move("shipped", 409)
				move("refunded")
				admin.call(t, "PATCH", rma, in)
				if before != stock() {
					t.Fatal("missing returned stock")
				}
			} else {
				if field(t, ticket, "refund_minor") != "0" {
					t.Fatal("exchange with refund")
				}
				move("refunded", 409)
				move("shipped")
				admin.call(t, "PATCH", rma, in, 422)
				in["replacement_carrier"] = "EMS"
				in["replacement_tracking"] = "TEST-" + number
				done := admin.call(t, "PATCH", rma, in)
				if done["replacement_tracking"] != in["replacement_tracking"] || field(t, done, "refund_minor") != "0" || after != stock() {
					t.Fatal("replacement stock or tracking mismatch")
				}
				buyer.call(t, "POST", ticketPath, object{"return_type": "refund", "reason": "replacement damaged"})
			}
			admin.call(t, "PATCH", rma, in, 409)
		})
	}
}
