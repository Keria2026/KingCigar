package events

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
)

// Listen receives committed changes from every writer, including separate
// expiration workers. Use a dedicated connection outside the API query pool.
func (h *OrderHub) Listen(ctx context.Context, config *pgx.ConnConfig, log *slog.Logger) error {
	connect := func() (*pgx.Conn, error) {
		conn, err := pgx.ConnectConfig(ctx, config.Copy())
		if err != nil {
			return nil, fmt.Errorf("connect order listener: %w", err)
		}
		var channel string
		err = conn.QueryRow(ctx, "SELECT 'cw_orders_' || md5(current_schema())").Scan(&channel)
		if err == nil {
			_, err = conn.Exec(ctx, "LISTEN "+pgx.Identifier{channel}.Sanitize())
		}
		if err != nil {
			_ = conn.Close(ctx)
			return nil, fmt.Errorf("listen for orders: %w", err)
		}
		return conn, nil
	}
	conn, err := connect()
	if err != nil {
		return err
	}
	go func() {
		for {
			if conn != nil {
				for {
					n, e := conn.WaitForNotification(ctx)
					if e != nil {
						break
					}
					var event OrderEvent
					if json.Unmarshal([]byte(n.Payload), &event) == nil && event.OrderNumber != "" {
						h.Publish(event)
					}
				}
				_ = conn.Close(ctx)
			}
			if ctx.Err() != nil {
				return
			}
			log.Warn("order notification channel disconnected, reconnecting")
			select {
			case <-ctx.Done():
				return
			case <-time.After(2 * time.Second):
			}
			conn, _ = connect()
		}
	}()
	return nil
}
