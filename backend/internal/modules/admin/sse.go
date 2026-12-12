package admin

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/king-cigar/backend/internal/platform/auth"
)

// ServeOrderStream streams real-time order creation, payment, and fulfillment events over SSE.
func (h *Handler) ServeOrderStream(w http.ResponseWriter, r *http.Request) {
	if h.authMgr != nil {
		claims, err := h.authMgr.RequireRole(r.Header.Get("Authorization"), auth.RoleSuperAdmin, auth.RoleAdmin)
		if err != nil {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		isSuper := claims.IsSuperAdmin || claims.Role == auth.RoleSuperAdmin
		perms := claims.Permissions
		if h.svc != nil && h.svc.HasDB() {
			profile, pErr := h.svc.ResolveAdminAccess(r.Context(), claims.Subject)
			if pErr != nil {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			isSuper = profile.IsSuperAdmin
			perms = profile.Permissions
		}
		if !auth.HasAnyPermission(isSuper, perms, []string{"overview:read", "orders:read"}) {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	// Disable the HTTP server's write deadline for long-lived SSE streams.
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	ctx := r.Context()
	eventsCh := h.svc.SubscribeOrderEvents(ctx)
	w.WriteHeader(http.StatusOK)

	_, _ = fmt.Fprintf(w, "event: connected\ndata: {\"status\":\"connected\",\"timestamp\":%q}\n\n", time.Now().UTC().Format(time.RFC3339))
	flusher.Flush()

	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case ev, open := <-eventsCh:
			if !open {
				return
			}
			payload, err := json.Marshal(ev)
			if err != nil {
				continue
			}
			_, _ = fmt.Fprintf(w, "event: order\ndata: %s\n\n", payload)
			flusher.Flush()
		case <-ticker.C:
			_, _ = fmt.Fprint(w, ": keepalive\n\n")
			flusher.Flush()
		}
	}
}
