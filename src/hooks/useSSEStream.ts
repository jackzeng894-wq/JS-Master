"use client";

import { useState, useRef, useCallback } from "react";

/**
 * 共享 SSE 流读取 Hook。
 *
 * 合并了之前 7 个组件中逐字节相同的 ReadableStream reader 循环。
 * 每个组件只需传入 onEvent 回调处理自己的事件类型分发。
 *
 * 🆕 自动重连：非 AbortError 时最多重试 3 次（指数退避）
 *
 * 用法：
 *   const { isStreaming, error, retryCount, startStream, abort } = useSSEStream();
 *   await startStream("/api/...", { nodeId, messages }, (data) => {
 *     if (data.type === "token") { ... }
 *   });
 */

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 1000;

interface UseSSEStreamReturn {
  /** 是否正在接收流 */
  isStreaming: boolean;
  /** 流式错误（非 AbortError） */
  error: string | null;
  /** 重试计数 */
  retryCount: number;
  /** 清除错误状态 */
  clearError: () => void;
  /** 启动一个 SSE 流 */
  startStream: (
    url: string,
    body: unknown,
    onEvent: (data: Record<string, unknown>) => void,
    maxRetries?: number,
  ) => Promise<void>;
  /** 中止当前流 */
  abort: () => void;
}

export function useSSEStream(): UseSSEStreamReturn {
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  /** 🆕 核心流读取逻辑，抽取为可重试的独立函数 */
  const readStream = useCallback(
    async (
      url: string,
      body: unknown,
      onEvent: (data: Record<string, unknown>) => void,
      signal: AbortSignal,
    ): Promise<void> => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`请求失败 (HTTP ${res.status})`);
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
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            onEvent(data);
          } catch {
            // 跳过非 JSON 行
          }
        }
      }
    },
    [],
  );

  const startStream = useCallback(
    async (
      url: string,
      body: unknown,
      onEvent: (data: Record<string, unknown>) => void,
      maxRetries: number = DEFAULT_MAX_RETRIES,
    ) => {
      setIsStreaming(true);
      setError(null);
      setRetryCount(0);

      let attempts = 0;

      while (attempts <= maxRetries) {
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          await readStream(url, body, onEvent, controller.signal);
          // 正常完成 → 退出重试循环
          setRetryCount(attempts);
          break;
        } catch (e) {
          const err = e as Error;
          // 用户主动中止 → 不重试
          if (err.name === "AbortError") break;

          attempts++;
          setRetryCount(attempts);

          if (attempts <= maxRetries) {
            const delay = DEFAULT_BASE_DELAY_MS * Math.pow(2, attempts - 1);
            console.warn(
              `[useSSEStream] 连接中断，${delay}ms 后第 ${attempts} 次重试...`,
              err.message,
            );
            await new Promise((resolve) => setTimeout(resolve, delay));
          } else {
            setError(`连接失败（已重试 ${maxRetries} 次）: ${err.message}`);
          }
        }
      }

      setIsStreaming(false);
    },
    [readStream],
  );

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { isStreaming, error, retryCount, clearError, startStream, abort };
}
