import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { API_BASE_URL } from "../../lib/api";
import { adminAuthorization } from "../access/session";

const orders = [
  "admin-overview",
  "admin-orders",
  "admin-order-detail",
  "admin-skus",
  "operating-report",
];
const related = [
  "returns",
  "customers",
  "customer",
  "agents",
  "commissions",
  "commission-statement",
  "agent-report",
  "catalog",
  "inventory",
  "commission-reviews",
];

// A single stream survives navigation. Reconnect and focus refresh all active
// views. Polling covers dropped notifications and roles without stream access.
export function useLiveOrders(enabled: boolean, canStream: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let refreshTimer: number | undefined;
    let retry: number | undefined;
    function refresh() {
      if (controller.signal.aborted || document.hidden || refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        void client.invalidateQueries(
          {
            predicate: (query) => {
              const [root, section] = query.queryKey;
              return (
                orders.includes(String(root)) ||
                (root === "operations" && related.includes(String(section)))
              );
            },
          },
          { cancelRefetch: false },
        );
      }, 120);
    }
    function connect() {
      if (controller.signal.aborted) return;
      function reconnect() {
        if (!controller.signal.aborted) retry = window.setTimeout(connect, 4000);
      }
      void readOrderStream(controller.signal, refresh, refresh).then(reconnect, reconnect);
    }
    if (canStream) connect();
    const fallback = window.setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.clearTimeout(retry);
      window.clearTimeout(refreshTimer);
      window.clearInterval(fallback);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [enabled, canStream, client]);
}

export async function readOrderStream(
  signal: AbortSignal,
  onConnect: () => void,
  onOrder: () => void,
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/v1/admin/orders/stream`, {
    headers: { Accept: "text/event-stream", Authorization: adminAuthorization() },
    signal,
    cache: "no-store",
  });
  if (!response.ok || !response.body) throw new Error("订单事件连接失败");

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  onConnect();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += value;
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        const message = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (message.split("\n").includes("event: order")) onOrder();
        boundary = buffer.indexOf("\n\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}
