// Package order manages shopping cart quoting, atomic order creation, state transitions, and timeout stock release.
package order

import "fmt"

const (
	// StatusPendingPayment indicates an order is awaiting payment confirmation and holds reserved inventory.
	StatusPendingPayment = "pending_payment"
	// StatusPaid indicates payment has been confirmed via webhook or demo completion.
	StatusPaid = "paid"
	// StatusProcessing indicates Geneva humidor packing and Boveda sealing is underway.
	StatusProcessing = "processing"
	// StatusShipped indicates the parcel has been handed to Swiss Post Priority / EMS / SF International.
	StatusShipped = "shipped"
	// StatusDelivered indicates the order arrived at the destination.
	StatusDelivered = "delivered"
	// StatusCancelled indicates an unpaid order was cancelled and its inventory returned.
	StatusCancelled = "cancelled"
	// StatusRefunded indicates a paid order was refunded.
	StatusRefunded = "refunded"
)

// CanTransition returns true when transitioning from `from` to `to` is permitted by the order state machine.
func CanTransition(from, to string) bool {
	switch from {
	case StatusPendingPayment:
		return to == StatusPaid || to == StatusCancelled
	case StatusPaid:
		return to == StatusProcessing || to == StatusRefunded
	case StatusProcessing:
		return to == StatusShipped || to == StatusRefunded
	case StatusShipped:
		return to == StatusDelivered || to == StatusRefunded
	case StatusDelivered:
		return to == StatusRefunded
	default:
		return false
	}
}

// CanFulfill restricts manual fulfillment to valid transitions, with one
// explicit recovery path for worker-released stock. Payment is still subject
// to receipt verification and a successful re-reservation in the same transaction.
func CanFulfill(from, to string, workerReleased, refundApproved, exchangePending bool) bool {
	if to == StatusPaid && from == StatusCancelled {
		return workerReleased
	}
	if refundApproved && (to == StatusProcessing || to == StatusShipped) {
		return false
	}
	if exchangePending && to == StatusRefunded {
		return false
	}
	return CanTransition(from, to)
}

// ValidateTransition verifies an order status transition and returns ErrInvalidOrderState when disallowed.
func ValidateTransition(from, to string) error {
	if !CanTransition(from, to) {
		return fmt.Errorf("%w: cannot transition order from %q to %q", ErrInvalidOrderState, from, to)
	}
	return nil
}
