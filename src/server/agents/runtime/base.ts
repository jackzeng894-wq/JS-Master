/**
 * BaseAgent — 所有智能体的抽象基类
 *
 * 每一个智能体都继承此类，获得：
 * - 身份标识 (identity)
 * - LLM 调用能力 (think / thinkOne / thinkWithRetry)
 * - 智能体间通信 (tell / ask / broadcast)
 * - 黑板读写 (read / write / readNamespace)
 * - 统一的错误处理 + 指标收集 (run)
 * - 🆕 LLM 超时保护（默认 60s）
 * - 🆕 LLM 重试机制（指数退避，最多 2 次）
 *
 * 子类只需要：
 * 1. 重写 systemPrompt getter — 返回角色特定的系统提示词
 * 2. 重写 capabilities getter — 声明能力
 * 3. 实现 execute(input) — 核心业务逻辑
 */

import type {
  AgentIdentity,
  AgentContext,
  AgentResult,
  AgentExecuteResult,
  AgentCapability,
  AgentMessage,
} from "@/server/agents/runtime/types";
import type { LlmChatOptions } from "@/server/llm/client";
import type { SparkMessage } from "@/server/llm/spark";
import { buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";

let agentIdCounter = 0;

/** LLM 调用默认超时（毫秒） */
const DEFAULT_LLM_TIMEOUT_MS = 60_000;

/** 重试默认参数 */
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 1000;

export abstract class BaseAgent {
  readonly identity: AgentIdentity;
  protected context!: AgentContext;
  protected llmCallCount = 0;
  protected startTime = 0;

  // ============================================================
  // Abstract — subclasses must implement
  // ============================================================

  /** 系统提示词。子类重写此 getter 返回角色特定的 prompt。 */
  abstract get systemPrompt(): string;

  /** 能力声明。Orchestrator 用于发现和验证。 */
  abstract get capabilities(): AgentCapability[];

  /**
   * 核心业务逻辑。Orchestrator 通过 run() 间接调用此方法。
   * 子类在此实现智能体的核心行为：调用 think()、与其他智能体通信、读写黑板。
   * 返回 AgentExecuteResult（不含 llmCalls/durationMs，由 run() 自动添加）。
   */
  abstract execute(input: unknown): Promise<AgentExecuteResult>;

  // ============================================================
  // Constructor
  // ============================================================

  constructor(type: string, role: string, scope?: string[]) {
    this.identity = {
      id: `${type}-${++agentIdCounter}-${Date.now()}`,
      type,
      role,
      scope: scope ?? [],
    };
  }

  // ============================================================
  // Lifecycle (called by Orchestrator)
  // ============================================================

  /**
   * 初始化。Orchestrator 在构造后调用一次。
   * 智能体在此订阅消息总线事件、初始化黑板状态。
   */
  async init(context: AgentContext): Promise<void> {
    this.context = context;
    this.context.log("info", `Agent ${this.identity.id} (${this.identity.type}) initialized`, {
      type: this.identity.type,
    });
  }

  /**
   * 执行包装器。Orchestrator 调用此方法（不是 execute 本身）。
   * 提供统一的计时、错误处理、LLM 调用计数。
   */
  async run(input: unknown): Promise<AgentResult> {
    this.startTime = Date.now();
    this.llmCallCount = 0;
    try {
      const result = await this.execute(input);
      return {
        success: result.success,
        data: result.data,
        summary: result.summary,
        error: result.error,
        llmCalls: this.llmCallCount,
        durationMs: Date.now() - this.startTime,
      };
    } catch (err) {
      this.context.log("error", `Agent ${this.identity.id} failed`, {
        error: String(err),
      });
      return {
        success: false,
        data: null,
        error: err instanceof Error ? err.message : String(err),
        llmCalls: this.llmCallCount,
        durationMs: Date.now() - this.startTime,
      };
    }
  }

  // ============================================================
  // LLM Access — 所有 LLM 调用的唯一入口
  // ============================================================

  /**
   * 非流式 LLM 调用（带超时保护）。
   * 自动在消息列表头部插入 system prompt（使用 this.identity.role + this.systemPrompt）。
   *
   * @throws {Error} 超时或 LLM 错误时抛出
   */
  protected async think(
    userMessages: SparkMessage[],
    options?: LlmChatOptions,
  ): Promise<string> {
    this.llmCallCount++;
    const messages: SparkMessage[] = [
      buildSystemPrompt(this.identity.role, this.systemPrompt),
      ...userMessages,
    ];

    const timeoutMs = options?.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;

    try {
      const result = await Promise.race([
        this.context.llm.chat(messages, options),
        new Promise<string>((_, reject) =>
          setTimeout(
            () => reject(new Error(`LLM timeout after ${timeoutMs}ms (agent: ${this.identity.type})`)),
            timeoutMs,
          ),
        ),
      ]);
      return result;
    } catch (err) {
      this.context.log("error", `LLM call failed for ${this.identity.type}`, {
        error: err instanceof Error ? err.message : String(err),
        timeoutMs,
      });
      throw err;
    }
  }

  /**
   * 便捷方法：用单个字符串作为用户消息调用 LLM。
   */
  protected async thinkOne(
    userContent: string,
    options?: LlmChatOptions,
  ): Promise<string> {
    return this.think([buildUserMessage(userContent)], options);
  }

  /**
   * 🆕 带指数退避重试的 LLM 调用。
   * 适用于关键路径（Guardian、资源生成），星火 API 偶发性失败时自动重试。
   *
   * @param userMessages 用户消息列表
   * @param options LLM 选项（含 timeoutMs / retry 配置）
   * @param maxRetries 最大重试次数（默认 2，总计 3 次尝试）
   * @param baseDelayMs 基础延迟毫秒（默认 1000，指数增长：1s → 2s → 4s）
   */
  protected async thinkWithRetry(
    userMessages: SparkMessage[],
    options?: LlmChatOptions,
    maxRetries: number = DEFAULT_MAX_RETRIES,
    baseDelayMs: number = DEFAULT_RETRY_BASE_DELAY_MS,
  ): Promise<string> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.think(userMessages, options);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        this.context.log(
          "warn",
          `LLM attempt ${attempt + 1}/${maxRetries + 1} failed for ${this.identity.type}`,
          { error: lastError.message },
        );

        if (attempt < maxRetries) {
          const delay = baseDelayMs * Math.pow(2, attempt);
          this.context.log("info", `Retrying in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError!;
  }

  // ============================================================
  // Inter-Agent Communication
  // ============================================================

  /**
   * 即发即忘：向另一个智能体（或广播）发送消息。
   */
  protected tell(to: string, type: "event" | "error", payload: unknown): void {
    this.context.bus.publish({
      from: this.identity.id,
      to,
      type,
      payload,
    });
  }

  /**
   * 请求-响应模式：向目标智能体发送请求并等待回复。
   * @param to 目标智能体 ID
   * @param payload 请求载荷
   * @param timeoutMs 超时毫秒（默认 30s）
   */
  protected async ask(
    to: string,
    payload: unknown,
    timeoutMs?: number,
  ): Promise<AgentMessage> {
    return this.context.bus.request(
      { from: this.identity.id, to, payload },
      timeoutMs,
    );
  }

  /**
   * 广播事件给会话中所有智能体。
   */
  protected broadcast(type: "event" | "error", payload: unknown): void {
    this.tell("*", type, payload);
  }

  // ============================================================
  // Blackboard Access
  // ============================================================

  /**
   * 从黑板读取值。默认使用本智能体类型的命名空间。
   */
  protected read<T = unknown>(key: string, namespace?: string): T | undefined {
    return this.context.blackboard.get<T>(namespace ?? this.identity.type, key);
  }

  /**
   * 向黑板写入值。默认使用本智能体类型的命名空间。
   */
  protected write<T = unknown>(key: string, value: T, namespace?: string): T | undefined {
    return this.context.blackboard.set<T>(namespace ?? this.identity.type, key, value);
  }

  /**
   * 读取另一个智能体的整个命名空间。
   */
  protected readNamespace(namespace: string): Record<string, unknown> {
    return this.context.blackboard.namespace(namespace);
  }
}
