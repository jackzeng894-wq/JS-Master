/**
 * Collaborative Agents — 协作智能体注册中心
 *
 * 提供统一的 AgentFactory，注册所有可用的智能体类型。
 * Orchestrator 通过此 factory 根据 agentType 字符串查找并实例化 Agent。
 *
 * 注册的智能体：
 * - GenOrchestrator：并行生成 6 种资源 + Guardian 校验
 * - Guardian：双通道事实性+安全性校验
 * - Resource-{type}：单类型资源生成 (lecture/mindmap/quiz/video-script/practice/extended)
 * - LearningPipeline：Analyzer→Profiler→Planner→Bridge 管道
 * - PipelineAnalyzer/Profiler/Planner/Bridge：管道子智能体
 * - EvaluationPanel：4 维并行评审 + 共识 + 反馈
 * - Eval-{dimension}：单维度评审 (innovation/practicality/completeness/difficulty)
 * - FeedbackGenerator：综合评价生成
 * - ReportWriter：学习报告生成 (individual/class/comparison)
 */

import { BaseAgent } from "@/server/agents/runtime/base";
import type { AgentFactory } from "@/server/agents/runtime/orchestrator";

import { GenOrchestratorAgent, ResourceAgent } from "@/server/agents/collaborative/gen-orchestrator";
import type { ResourceType } from "@/server/agents/collaborative/gen-orchestrator";
import { GuardianAgent } from "@/server/agents/collaborative/guardian";
import { LearningPipelineAgent, createPipelineAgentFactory } from "@/server/agents/collaborative/learning-pipeline";
import { EvaluationPanelAgent, createEvalPanelAgentFactory } from "@/server/agents/collaborative/evaluation-panel";
import { ReportWriterAgent } from "@/server/agents/collaborative/report-writer";

const RESOURCE_TYPES: ResourceType[] = [
  "lecture", "mindmap", "quiz", "video-script", "practice", "extended",
];

/**
 * 创建完整的 Agent 工厂，注册所有协作智能体类型。
 */
export function createAgentFactory(): AgentFactory {
  // Sub-factories
  const pipelineFactory = createPipelineAgentFactory();
  const evalPanelFactory = createEvalPanelAgentFactory();

  // Top-level agents
  const topLevel: Record<string, () => BaseAgent> = {
    GenOrchestrator: () => new GenOrchestratorAgent("GenOrchestrator", "内容生成主编排器"),
    Guardian: () => new GuardianAgent("Guardian", "内容校验守门人"),
    LearningPipeline: () => new LearningPipelineAgent("LearningPipeline", "学习分析管道编排器"),
    EvaluationPanel: () => new EvaluationPanelAgent("EvaluationPanel", "项目评审委员长"),
    ReportWriter: () => new ReportWriterAgent("ReportWriter", "学习报告生成专家"),
  };

  // Resource agents
  for (const rt of RESOURCE_TYPES) {
    topLevel[`Resource-${rt}`] = () => new ResourceAgent(rt);
  }

  return (type: string): BaseAgent | undefined => {
    // Try top-level first
    const topFactory = topLevel[type];
    if (topFactory) return topFactory();

    // Try pipeline sub-agents
    const pipelineAgent = pipelineFactory(type);
    if (pipelineAgent) return pipelineAgent;

    // Try eval panel sub-agents
    const evalAgent = evalPanelFactory(type);
    if (evalAgent) return evalAgent;

    return undefined;
  };
}

// Re-exports for convenience
export { GenOrchestratorAgent, ResourceAgent } from "@/server/agents/collaborative/gen-orchestrator";
export { GuardianAgent } from "@/server/agents/collaborative/guardian";
export { LearningPipelineAgent } from "@/server/agents/collaborative/learning-pipeline";
export { EvaluationPanelAgent } from "@/server/agents/collaborative/evaluation-panel";
export { ReportWriterAgent } from "@/server/agents/collaborative/report-writer";
export type { ResourceType, GenResult } from "@/server/agents/collaborative/gen-orchestrator";
export type { GuardianResult } from "@/server/agents/collaborative/guardian";
export type { PipelineInput, PipelineOutput } from "@/server/agents/collaborative/learning-pipeline";
export type { AIReview, EvaluationInput, DimensionScore } from "@/server/agents/collaborative/evaluation-panel";
export type { ReportWriterInput, ReportOutput, ReportType } from "@/server/agents/collaborative/report-writer";
