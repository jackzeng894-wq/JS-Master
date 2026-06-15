/**
 * MessageBus — 进程内类型化事件总线
 *
 * 提供智能体间通信的三种模式：
 * 1. publish (即发即忘)：向指定智能体发送消息，不等待回复
 * 2. subscribe (订阅)：注册消息处理器，接收发给自己的消息
 * 3. request/reply (请求-响应)：发送请求并等待响应，带超时保护
 *
 * 消息路由支持：
 * - 精确匹配：msg.to === "guardian-factual-3-1717500000000"
 * - 广播：msg.to === "*"  所有订阅 "*" 的处理器都会收到
 * - 前缀匹配：msg.to === "guardian-*" 匹配所有 guardian- 开头的智能体
 */

import { EventEmitter } from "events";
import type { AgentMessage } from "@/server/agents/runtime/types";
import type { MessageBus as IMessageBus } from "@/server/agents/runtime/types";

let msgIdCounter = 0;
function nextMsgId(): string {
  return `msg-${++msgIdCounter}-${Date.now()}`;
}

interface PendingRequest {
  resolve: (msg: AgentMessage) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** 消息历史最大保留条数，超出时自动清理旧消息防止内存泄漏 */
const MAX_MESSAGE_HISTORY = 500;

export class MessageBus extends EventEmitter implements IMessageBus {
  readonly sessionId: string;
  private messages: AgentMessage[] = [];
  private pendingRequests = new Map<string, PendingRequest>();

  constructor(sessionId: string) {
    super();
    this.sessionId = sessionId;
    this.setMaxListeners(100);
  }

  // ---- Subscribe ----

  subscribe(
    recipientId: string,
    handler: (msg: AgentMessage) => void | Promise<void>,
  ): () => void {
    const eventName = `msg:${recipientId}`;

    const wrappedHandler = async (msg: AgentMessage) => {
      try {
        await handler(msg);
      } catch (err) {
        console.error(`[MessageBus] Handler error for ${recipientId}:`, err);
      }
    };

    this.on(eventName, wrappedHandler);
    return () => { this.off(eventName, wrappedHandler); };
  }

  // ---- Publish (fire-and-forget) ----

  publish(msg: Omit<AgentMessage, "id" | "timestamp">): void {
    const fullMsg: AgentMessage = {
      ...msg,
      id: nextMsgId(),
      timestamp: Date.now(),
    };
    this.messages.push(fullMsg);

    // 🆕 自动清理超出上限的旧消息，防止长时间会话内存泄漏
    while (this.messages.length > MAX_MESSAGE_HISTORY) {
      this.messages.shift();
    }

    // Deliver to specific recipient
    if (msg.to !== "*") {
      this.emit(`msg:${msg.to}`, fullMsg);
    }

    // Broadcast subscribers
    this.emit("msg:*", fullMsg);

    // Prefix wildcard matching (e.g., "guardian-*" matches "guardian-factual-...")
    if (msg.to !== "*") {
      const parts = msg.to.split("-");
      if (parts.length >= 2) {
        const prefix = parts.slice(0, -1).join("-") + "-*";
        this.emit(`msg:${prefix}`, fullMsg);
      }
    }
  }

  // ---- Request-Response ----

  request(
    msg: Omit<AgentMessage, "id" | "timestamp" | "type" | "correlationId">,
    timeoutMs = 30000,
  ): Promise<AgentMessage> {
    const correlationId = nextMsgId();
    const fullMsg: AgentMessage = {
      ...msg,
      id: nextMsgId(),
      type: "request",
      correlationId,
      timestamp: Date.now(),
    };

    return new Promise<AgentMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(correlationId);
        reject(new Error(`Request ${correlationId} to ${msg.to} timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pendingRequests.set(correlationId, { resolve, reject, timer });

      // Listen for the response
      const unsubscribe = this.subscribe(msg.from, (response: AgentMessage) => {
        if (response.type === "response" && response.correlationId === correlationId) {
          const pending = this.pendingRequests.get(correlationId);
          if (pending) {
            clearTimeout(pending.timer);
            this.pendingRequests.delete(correlationId);
            unsubscribe();
            resolve(response);
          }
        }
      });

      // Deliver the request
      this.messages.push(fullMsg);
      if (msg.to !== "*") {
        this.emit(`msg:${msg.to}`, fullMsg);
      }
      this.emit("msg:*", fullMsg);
    });
  }

  /**
   * Reply to a request message. Called by the agent that received a request.
   */
  reply(requestMsg: AgentMessage, payload: unknown, error?: string): void {
    const response: AgentMessage = {
      id: nextMsgId(),
      from: requestMsg.to,
      to: requestMsg.from,
      type: error ? "error" : "response",
      correlationId: requestMsg.correlationId!,
      payload,
      timestamp: Date.now(),
    };
    this.messages.push(response);
    this.emit(`msg:${response.to}`, response);
    this.emit("msg:*", response);
  }

  // ---- History ----

  history(): AgentMessage[] {
    return [...this.messages];
  }

  messageCount(): number {
    return this.messages.length;
  }

  /** Clear message history between workflow runs in the same session. */
  clearHistory(): void {
    this.messages = [];
    this.pendingRequests.forEach((pending) => {
      clearTimeout(pending.timer);
      pending.reject(new Error("MessageBus cleared"));
    });
    this.pendingRequests.clear();
  }
}
