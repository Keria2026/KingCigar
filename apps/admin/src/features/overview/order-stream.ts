import { API_BASE_URL } from "../../lib/api";
import { adminAuthorization } from "../access/session";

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
