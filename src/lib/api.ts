/**
 * API 调用封装
 */

const BASE_URL = "/api";

// ============================================================
// SSE 服务端工具函数（供 API 路由使用）
// ============================================================

/**
 * 向 SSE 流发送一条事件
 */
export function sendSSE(
  controller: ReadableStreamDefaultController<Uint8Array>,
  data: string
): void {
  controller.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));
}

/**
 * 标准 SSE Response headers
 */
export const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

export async function apiPost<T = unknown>(
  path: string,
  body: unknown
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Request failed" }));
    throw new Error(error.message || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function apiGet<T = unknown>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Request failed" }));
    throw new Error(error.message || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * SSE 流式请求
 */
export function createSSEStream(
  path: string,
  body: unknown,
  onEvent: (event: string, data: string) => void,
  onError?: (error: Error) => void,
  onComplete?: () => void
): AbortController {
  const controller = new AbortController();

  fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("event: ")) {
            const event = line.slice(7).trim();
            onEvent(event, "");
          } else if (line.startsWith("data: ")) {
            const data = line.slice(6);
            onEvent("message", data);
          }
        }
      }
      onComplete?.();
    })
    .catch((err) => {
      if (err.name !== "AbortError") {
        onError?.(err);
      }
    });

  return controller;
}
