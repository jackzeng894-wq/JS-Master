/**
 * LLM Client 接缝 — 为所有 Agent 提供可替换的 LLM 调用接口
 *
 * 设计原则（来自 architecture glossary）：
 * - Interface：LlmClient — 一个 chat() 方法，所有 Agent 依赖它
 * - Adapter：SparkLlmClient — 生产环境适配器，封装 sparkChat
 * - Seam：getLlmClient() / setLlmClient() — 可在测试中替换为 FakeLlmClient
 * - Depth：小接口，大行为 — Agent 只需要知道 chat(messages, opts) => string
 *
 * 一个适配器 = 假设的接缝。两个适配器 = 真实的接缝。
 * 当前有一个（SparkLlmClient）；测试时创建第二个（FakeLlmClient）验证接缝有效。
 */

import {
  sparkChat,
  sparkChatStream,
  type SparkMessage,
  type SparkModelVersion,
} from "@/server/llm/spark";

// ============================================================
// 接口
// ============================================================

export interface LlmChatOptions {
  temperature?: number;
  maxTokens?: number;
  /** 🆕 LLM 调用超时毫秒（默认 60000）。BaseAgent.think() 用 Promise.race 实现。 */
  timeoutMs?: number;
}

export interface LlmStreamOptions extends LlmChatOptions {
  model?: SparkModelVersion;
  uid?: string;
}

export interface LlmClient {
  /**
   * 发送消息到 LLM，返回完整回复文本。
   * 所有 Agent 通过这个单一接口调用 LLM，不感知底层实现（Spark / 测试模拟）。
   */
  chat(messages: SparkMessage[], options?: LlmChatOptions): Promise<string>;

  /**
   * 🆕 流式调用 LLM，逐 token 返回。
   * 智能体需要流式输出时（如对话界面、代码生成）调用此方法。
   */
  chatStream(
    messages: SparkMessage[],
    options?: LlmStreamOptions,
  ): AsyncGenerator<string, void, unknown>;
}

// ============================================================
// 生产适配器
// ============================================================

export class SparkLlmClient implements LlmClient {
  async chat(messages: SparkMessage[], options: LlmChatOptions = {}): Promise<string> {
    return sparkChat(messages, {
      temperature: options.temperature,
      maxTokens: options.maxTokens,
    });
  }

  async *chatStream(
    messages: SparkMessage[],
    options: LlmStreamOptions = {},
  ): AsyncGenerator<string, void, unknown> {
    yield* sparkChatStream(messages, {
      model: options.model ?? "spark-4.0-ultra",
      temperature: options.temperature,
      maxTokens: options.maxTokens,
      uid: options.uid,
    });
  }
}

// ============================================================
// 模块级单例
// ============================================================

let defaultClient: LlmClient = new SparkLlmClient();

/** 获取当前 LLM 客户端。Agent 调用此函数获取 LLM 能力。 */
export function getLlmClient(): LlmClient {
  return defaultClient;
}

/** 替换 LLM 客户端（测试/开发时注入 FakeLlmClient）。 */
export function setLlmClient(client: LlmClient): void {
  defaultClient = client;
}

/** 重置为生产适配器。测试 teardown 时调用。 */
export function resetLlmClient(): void {
  defaultClient = new SparkLlmClient();
}
