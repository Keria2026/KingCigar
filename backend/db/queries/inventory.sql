-- name: FindStockAdjustment :one
SELECT operator_email, adjustment, relative, reason FROM inventory_adjustment_requests
WHERE sku_id = @sku_id AND request_key = @request_key;

-- name: RegisterStockAdjustment :exec
INSERT INTO inventory_adjustment_requests(sku_id,request_key,operator_email,adjustment,relative,reason,stock_after)
VALUES (@sku_id,@request_key,@operator_email,@adjustment,@relative,@reason,@stock_after);
