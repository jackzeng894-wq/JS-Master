/**
 * Agent Runtime — 多智能体运行时核心类型定义
 *
 * 本模块定义了智能体系统中所有实体之间的契约：
 * - AgentIdentity：智能体身份标识
 * - AgentMessage：智能体间通信消息
 * - AgentContext：智能体运行时上下文（黑板 + 消息总线 + LLM 客户端）
 * - Blackboard / MessageBus：协作基础设施接口
 * - WorkflowDefinition：编排工作流定义
 * - OrchestratorEvent：编排事件（供前端 SSE 消费）
 */

import type { LlmClient } from "@/server/llm/client";

// ============================================================
// Agent Identity
// ============================================================

export interface AgentIdentity {
  /** 智能体实例唯一 ID，如 "guardian-factual-3-1717500000000" */
  id: string;
  /** 智能体类型名，如 "Guardian", "Analyzer", "GenOrchestrator" */
  type: string;
  /** 人类可读的角色标签，如 "内容事实性校验专家" */
  role: string;
  /** 允许通信的智能体类型列表（空 = 允许全部） */
  scope: string[];
}

// ============================================================
// Agent Messages (inter-agent communication)
// ============================================================

export interface AgentMessage {
  id: string;
  from: string; // sender agent id
  to: string;   // recipient agent id, or "*" for broadcast
  type: "request" | "response" | "event" | "error";
  correlationId?: string; // links request ↔ response pairs
  payload: unknown;
  timestamp: number;
}

// ============================================================
// Agent Spawner (minimal interface for spawning sub-agents)
// ============================================================

export interface AgentSpawner {
  spawn(agentType: string, input: unknown): Promise<AgentResult>;
  spawnParallel(tasks: Array<{ agentType: string; input: unknown; label?: string }>): Promise<(AgentResult | null)[]>;
}

// ============================================================
// Agent Context (injected by Orchestrator at init())
// ============================================================

export interface AgentContext {
  /** 会话级隔离键值存储，所有智能体共享 */
  blackboard: Blackboard;
  /** 进程内类型化事件总线 */
  bus: MessageBus;
  /** LLM 客户端（生产 SparkLlmClient 或测试 FakeLlmClient） */
  llm: LlmClient;
  /** 会话标识符，关联智能体、黑板、消息总线 */
  sessionId: string;
  /** 会话级元数据 */
  metadata: Record<string, unknown>;
  /** 绑定到当前 Agent 实例的日志器 */
  log: (level: "info" | "warn" | "error", msg: string, data?: unknown) => void;
  /** 🆕 子智能体编排器 — 协作智能体通过此接口 spawn 子智能体 */
  orchestrator: AgentSpawner;
}

// ============================================================
// Agent Result
// ============================================================

/** Inner result returned by Agent.execute() — metrics added by BaseAgent.run() */
export interface AgentExecuteResult<T = unknown> {
  success: boolean;
  data: T;
  summary?: string;
  error?: string;
}

/** Full result including metrics — returned by BaseAgent.run() and Orchestrator.spawn() */
export interface AgentResult<T = unknown> extends AgentExecuteResult<T> {
  llmCalls: number;
  durationMs: number;
}

// ============================================================
// Agent Capability (declared by agent for Orchestrator discovery)
// ============================================================

export interface AgentCapability {
  name: string;
  description: string;
  inputSchema: Record<string, string>;
  outputSchema: Record<string, string>;
  costTier: "low" | "medium" | "high";
  parallelizable: boolean;
}

// ============================================================
// Blackboard Interface
// ============================================================

export interface Blackboard {
  get<T = unknown>(namespace: string, key: string): T | undefined;
  set<T = unknown>(namespace: string, key: string, value: T): T | undefined;
  namespace(namespace: string): Record<string, unknown>;
  delete(namespace: string, key: string): boolean;
  has(namespace: string, key: string): boolean;
  namespaces(): string[];
  snapshot(): Record<string, Record<string, unknown>>;
  clear(namespace?: string): void;
}

// ============================================================
// MessageBus Interface
// ============================================================

export interface MessageBus {
  subscribe(
    recipientId: string,
    handler: (msg: AgentMessage) => void | Promise<void>,
  ): () => void;

  publish(msg: Omit<AgentMessage, "id" | "timestamp">): void;

  request(
    msg: Omit<AgentMessage, "id" | "timestamp" | "type" | "correlationId">,
    timeoutMs?: number,
  ): Promise<AgentMessage>;

  history(): AgentMessage[];
  messageCount(): number;
}

// ============================================================
// Workflow Definition (declarative orchestration)
// ============================================================

export type WorkflowStep =
  | {
      id: string;
      type: "single";
      agentType: string;
      input?: string;  // blackboard key to read input from
      output: string;  // blackboard key to write result to
      timeoutMs?: number;
    }
  | {
      id: string;
      type: "parallel";
      agents: Array<{
        agentType: string;
        input?: string;
        output: string;
      }>;
      failFast?: boolean;
      timeoutMs?: number;
    };

export interface WorkflowDefinition {
  name: string;
  steps: WorkflowStep[];
  metadata?: Record<string, unknown>;
}

// ============================================================
// Orchestrator Events (for SSE streaming to frontend)
// ============================================================

export type OrchestratorEvent =
  | { type: "workflow_started"; workflow: string; sessionId: string }
  | { type: "step_started"; workflow: string; stepId: string; agentType: string; agentId: string }
  | { type: "step_completed"; workflow: string; stepId: string; agentType: string; agentId: string; result: AgentResult }
  | { type: "step_failed"; workflow: string; stepId: string; agentType: string; agentId: string; error: string }
  | { type: "workflow_completed"; workflow: string; sessionId: string; results: Record<string, AgentResult> }
  | { type: "workflow_failed"; workflow: string; sessionId: string; error: string }
  | { type: "progress"; workflow: string; completed: number; total: number; currentStep: string };

export type OrchestratorEventHandler = (event: OrchestratorEvent) => void;
