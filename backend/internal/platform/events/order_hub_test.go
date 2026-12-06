package events_test

import (
	"context"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/platform/events"
)

func TestOrderHubPublishSubscribe(t *testing.T) {
	t.Parallel()

	hub := events.NewOrderHub()
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()

	ch := hub.Subscribe(ctx)
	if hub.SubscriberCount() != 1 {
		t.Fatalf("SubscriberCount = %d, want 1", hub.SubscriberCount())
	}

	hub.Publish(events.OrderEvent{
		Type:            "order.created",
		OrderNumber:     "KC-20261206-TEST01",
		Status:          "pending_payment",
		TotalMinor:      663410,
		DisplayCurrency: "CNY",
		PaymentProvider: "hosted_demo",
	})

	select {
	case ev := <-ch:
		if ev.OrderNumber != "KC-20261206-TEST01" {
			t.Fatalf("received OrderNumber %q", ev.OrderNumber)
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for published event")
	}
}
