// Package events provides in-process pub/sub streams for real-time order notifications.
package events

import (
	"context"
	"sync"
	"time"
)

const subscriberBufferSize = 32

// OrderEvent represents a real-time order lifecycle event broadcast to admin SSE streams.
type OrderEvent struct {
	Type            string    `json:"type"`
	OrderNumber     string    `json:"order_number"`
	Status          string    `json:"status"`
	TotalMinor      int64     `json:"total_minor"`
	DisplayCurrency string    `json:"display_currency"`
	PaymentProvider string    `json:"payment_provider"`
	OccurredAt      time.Time `json:"occurred_at"`
}

// OrderHub broadcasts OrderEvent updates to active subscribers without blocking writers.
type OrderHub struct {
	mu          sync.RWMutex
	subscribers map[uint64]chan OrderEvent
	nextID      uint64
}

// NewOrderHub constructs an initialized OrderHub ready for concurrent subscribers.
func NewOrderHub() *OrderHub {
	return &OrderHub{
		subscribers: make(map[uint64]chan OrderEvent),
	}
}

// Subscribe registers a listener bound to ctx cancellation and closes its channel on exit.
func (h *OrderHub) Subscribe(ctx context.Context) <-chan OrderEvent {
	ch := make(chan OrderEvent, subscriberBufferSize)

	h.mu.Lock()
	h.nextID++
	id := h.nextID
	h.subscribers[id] = ch
	h.mu.Unlock()

	go func() {
		<-ctx.Done()
		h.mu.Lock()
		if existing, ok := h.subscribers[id]; ok {
			delete(h.subscribers, id)
			close(existing)
		}
		h.mu.Unlock()
	}()

	return ch
}

// Publish fans an OrderEvent out to current subscribers without blocking on full buffers.
func (h *OrderHub) Publish(ev OrderEvent) {
	if h == nil {
		return
	}
	if ev.OccurredAt.IsZero() {
		ev.OccurredAt = time.Now().UTC()
	}

	h.mu.RLock()
	defer h.mu.RUnlock()

	for _, ch := range h.subscribers {
		select {
		case ch <- ev:
		default:
		}
	}
}

// SubscriberCount reports the current number of active SSE subscribers.
func (h *OrderHub) SubscriberCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.subscribers)
}
