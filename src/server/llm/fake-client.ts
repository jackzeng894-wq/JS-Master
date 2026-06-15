/**
 * Fake LLM Client — 测试专用适配器
 *
 * 验证 LlmClient 接缝有效：两个适配器 = 真实接缝。
 * 在测试中通过 setLlmClient(fakeClient) 注入，无需网络连接。
 *
 * 用法：
 *   import { setLlmClient, resetLlmClient } from "@/server/llm/client";
 *   import { FakeLlmClient } from "@/server/llm/fake-client";
 *
 *   beforeAll(() => setLlmClient(new FakeLlmClient()));
 *   afterAll(() => resetLlmClient());
 */

import type { LlmClient, LlmChatOptions, LlmStreamOptions } from "@/server/llm/client";
import type { SparkMessage } from "@/server/llm/spark";

export class FakeLlmClient implements LlmClient {
  /** 预定义响应映射：根据消息内容中的关键词匹配预设回复 */
  private responses: Map<string, string> = new Map();

  /** 调用记录，用于测试断言 */
  callHistory: Array<{ messages: SparkMessage[]; options: LlmChatOptions }> = [];

  /** 注册一个关键词→响应映射 */
  when(contains: string, reply: string): this {
    this.responses.set(contains, reply);
    return this;
  }

  /** 设置默认兜底响应 */
  defaultReply: string = JSON.stringify({ result: "ok" });

  async chat(messages: SparkMessage[], options: LlmChatOptions = {}): Promise<string> {
    this.callHistory.push({ messages, options });

    const combined = messages.map((m) => m.content).join(" ");

    let matched: string | undefined;
    this.responses.forEach((reply, keyword) => {
      if (matched === undefined && combined.includes(keyword)) {
        matched = reply;
      }
    });
    if (matched !== undefined) return matched;

    return this.defaultReply;
  }

  /** 🆕 流式调用，逐字符 yield 预定义响应 */
  async *chatStream(
    messages: SparkMessage[],
    options: LlmStreamOptions = {},
  ): AsyncGenerator<string, void, unknown> {
    const reply = await this.chat(messages, options);
    // Yield character-by-character to simulate streaming
    for (let i = 0; i < reply.length; i += 3) {
      yield reply.slice(i, i + 3);
      // Small delay to simulate network latency
      await new Promise((r) => setTimeout(r, 1));
    }
  }

  /** 清除调用记录 */
  resetHistory(): void {
    this.callHistory = [];
  }
}
