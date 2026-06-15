/**
 * Agent Runtime — 多智能体运行时
 *
 * 提供构建真正多智能体协作系统所需的核心基础设施：
 * - BaseAgent：智能体抽象基类
 * - Blackboard：会话级共享黑板
 * - MessageBus：智能体间消息总线
 * - Orchestrator：声明式工作流编排引擎
 *
 * 使用方式：
 *   1. 继承 BaseAgent 实现具体智能体
 *   2. 创建 AgentFactory 注册智能体类型
 *   3. 创建 Orchestrator 并运行工作流
 */

export { BaseAgent } from "@/server/agents/runtime/base";
export { Blackboard } from "@/server/agents/runtime/blackboard";
export { MessageBus } from "@/server/agents/runtime/bus";
export { Orchestrator } from "@/server/agents/runtime/orchestrator";
export type { AgentFactory } from "@/server/agents/runtime/orchestrator";
export type {
  AgentIdentity,
  AgentMessage,
  AgentContext,
  AgentExecuteResult,
  AgentResult,
  AgentCapability,
  Blackboard as BlackboardInterface,
  MessageBus as MessageBusInterface,
  AgentSpawner,
  WorkflowStep,
  WorkflowDefinition,
  OrchestratorEvent,
  OrchestratorEventHandler,
} from "@/server/agents/runtime/types";
