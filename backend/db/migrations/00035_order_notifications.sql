-- +goose Up
-- +goose StatementBegin
CREATE FUNCTION notify_order_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  event_name text := 'order.updated';
  item orders%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'DELETE' THEN
      item := OLD;
      event_name := 'order.deleted';
    ELSE
      item := NEW;
      IF TG_OP = 'INSERT' THEN
        event_name := 'order.created';
      ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
        event_name := 'order.' || NEW.status;
      END IF;
    END IF;
  ELSE
    SELECT * INTO item FROM orders WHERE id=NEW.order_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF TG_TABLE_NAME = 'order_returns' THEN
      event_name := 'order.return';
    ELSE
      event_name := 'order.payment_reported';
    END IF;
  END IF;
  PERFORM pg_notify('cw_orders_' || md5(TG_TABLE_SCHEMA),json_build_object(
    'type',event_name,'order_number',item.order_number,'status',item.status,
    'total_minor',item.total_minor,'display_currency',item.display_currency,
    'payment_provider',item.payment_provider
  )::text);
  RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER committed_order_change AFTER INSERT OR DELETE OR UPDATE OF status,tracking_carrier,tracking_number ON orders
FOR EACH ROW EXECUTE FUNCTION notify_order_change();
CREATE TRIGGER committed_return_change AFTER INSERT OR UPDATE OF status ON order_returns
FOR EACH ROW EXECUTE FUNCTION notify_order_change();
CREATE TRIGGER committed_late_payment AFTER INSERT OR UPDATE OF payment_reported_at ON order_payment_reviews
FOR EACH ROW WHEN (NEW.payment_reported_at IS NOT NULL) EXECUTE FUNCTION notify_order_change();
-- +goose Down
DROP TRIGGER committed_late_payment ON order_payment_reviews;
DROP TRIGGER committed_return_change ON order_returns;
DROP TRIGGER committed_order_change ON orders;
DROP FUNCTION notify_order_change();
