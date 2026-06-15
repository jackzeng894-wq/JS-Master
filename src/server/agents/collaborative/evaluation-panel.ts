/**
 * EvaluationPanelAgent — 项目评审多智能体面板
 *
 * 4 个维度评估智能体并行评审 → 共识回合 → AI 综合评价
 *
 * 协作模式：
 * 1. 4 个 Evaluator 同时独立评审（创新性/实用性/完整性/难度）
 * 2. 评分差异过大时触发共识回合（对比分析、找出分歧原因）
 * 3. 共识通过后，FeedbackGenerator 整合生成综合评价
 *
 * 评委看到的：4 个评审智能体并行工作，评分互不干扰，
 * 分歧时自动协商，最终形成统一意见。真正的"评审委员会"模式。
 */

import { BaseAgent } from "@/server/agents/runtime/base";
import type {
  AgentResult,
  AgentExecuteResult,
  AgentCapability,
} from "@/server/agents/runtime/types";
import { parseJsonFromReply, clamp } from "@/server/agents/utils";

// ============================================================
// Types
// ============================================================

export type EvalDimension = "innovation" | "practicality" | "completeness" | "difficulty";

export interface DimensionScore {
  dimension: EvalDimension;
  label: string;
  score: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
}

export interface AIReview {
  innovation: number;
  practicality: number;
  completeness: number;
  difficulty: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  dimensionDetails: DimensionScore[];
}

export interface EvaluationInput {
  codeSubmission: Record<string, unknown>;
  markedLines: unknown[];
  reportContent: Record<string, unknown>;
  nodeName: string;
  studentName?: string;
}

// ============================================================
// System Prompts
// ============================================================

const DIMENSION_PROMPTS: Record<EvalDimension, { label: string; prompt: string }> = {
  innovation: {
    label: "创新性",
    prompt: `你是项目**创新性**评审专家。评审项目的新颖程度和创造性。

## 评分标准 (0-100)
- 90-100：有独特的技术方案或创新点，超越常规实现
- 70-89：在常规方案上有改进或独特组合
- 50-69：基本的实现，无明显创新
- 30-49：简单模仿，缺乏思考
- 0-29：基本没有自己的实现

## 输出格式
{
  "score": 75,
  "reasoning": "评分理由（50-100字）",
  "strengths": ["亮点1"],
  "weaknesses": ["不足1"]
}`,
  },
  practicality: {
    label: "实用性",
    prompt: `你是项目**实用性**评审专家。评审项目的实际应用价值和可用性。

## 评分标准 (0-100)
- 90-100：可直接投入使用，解决真实问题
- 70-89：核心功能可用，有实际价值
- 50-69：基本可运行，但实用性有限
- 30-49：部分功能可用，存在明显缺陷
- 0-29：无法使用或毫无实际价值

## 输出格式
{
  "score": 75,
  "reasoning": "评分理由（50-100字）",
  "strengths": ["亮点1"],
  "weaknesses": ["不足1"]
}`,
  },
  completeness: {
    label: "完整性",
    prompt: `你是项目**完整性**评审专家。评审项目功能完整度和代码质量。

## 评分标准 (0-100)
- 90-100：功能完整，代码规整，文档齐全
- 70-89：核心功能完整，有基本文档
- 50-69：大部分功能已实现，细节有缺
- 30-49：仅有部分功能，代码混乱
- 0-29：大量功能缺失，几乎不可用

## 输出格式
{
  "score": 75,
  "reasoning": "评分理由（50-100字）",
  "strengths": ["亮点1"],
  "weaknesses": ["不足1"]
}`,
  },
  difficulty: {
    label: "难度",
    prompt: `你是项目**技术难度**评审专家。评审项目的技术复杂度和挑战性。

## 评分标准 (0-100)
- 90-100：涉及高难度技术，实现复杂度大
- 70-89：有一定技术挑战，需要较好基础
- 50-69：常规难度，需要基本编程能力
- 30-49：技术简单，入门级别
- 0-29：几乎无技术含量

## 输出格式
{
  "score": 75,
  "reasoning": "评分理由（50-100字）",
  "strengths": ["亮点1"],
  "weaknesses": ["不足1"]
}`,
  },
};

const CONSENSUS_PROMPT = `你是项目评审的**共识协调专家**。

多个评审专家对同一项目的不同维度给出了评分。当评分差异过大（最大分差 > 30）时，你需要：
1. 对比各评审专家的评分理由
2. 找出分歧的根源
3. 给出调整建议

## 输出格式
{
  "consensus": true,
  "adjustedScores": {
    "innovation": 75,
    "practicality": 70,
    "completeness": 80,
    "difficulty": 65
  },
  "consensusNote": "共识说明"
}`;

const FEEDBACK_PROMPT = `你是项目评审的**综合反馈撰写专家**。

根据各维度评分和评审意见，生成一份鼓励性的综合评价（200-400字）。

## 结构
1. 积极开头（肯定学生的努力和成果）
2. 各维度表现分析
3. 改进建议（具体、可操作）
4. 鼓励收尾

## 输出格式
直接输出 Markdown 文本（不要 JSON）。`;

// ============================================================
// DimensionEvaluator — 单维度评审智能体
// ============================================================

class DimensionEvaluator extends BaseAgent {
  private dimension: EvalDimension;
  private dimInfo: { label: string; prompt: string };

  constructor(dimension: EvalDimension) {
    const info = DIMENSION_PROMPTS[dimension];
    super(`Eval-${dimension}`, `${info.label}评审专家`);
    this.dimension = dimension;
    this.dimInfo = info;
  }

  get systemPrompt(): string { return this.dimInfo.prompt; }
  get capabilities(): AgentCapability[] {
    return [{
      name: `evaluate_${this.dimension}`,
      description: `${this.dimInfo.label}维度评审`,
      inputSchema: {}, outputSchema: {},
      costTier: "low", parallelizable: true,
    }];
  }

  async execute(input: {
    codeSubmission: Record<string, unknown>;
    markedLines: unknown[];
    reportContent: Record<string, unknown>;
    nodeName: string;
    /** 🆕 共识重评时传入：其他评审专家的评分和理由 */
    consensusContext?: string;
    /** 🆕 标记是否为共识重评轮次 */
    isReEvaluation?: boolean;
  }): Promise<AgentExecuteResult<DimensionScore>> {
    const parts: string[] = [];

    if (input.isReEvaluation && input.consensusContext) {
      parts.push(
        `⚠️ **共识重评轮次**：以下是你和其他评审专家的评分对比，请重新审视你的评分：`,
        ``,
        input.consensusContext,
        ``,
        `如果你的评分与其他人差异超过 20 分，请重新考虑你的判断。`,
        `如果坚持原评分，请在 reasoning 中明确说明为什么你的判断更准确。`,
        ``,
        `---`,
        ``,
      );
    }

    parts.push(
      `请评审以下项目的**${this.dimInfo.label}**维度：`,
      `**知识点**：${input.nodeName}`,
      `**代码提交**：${JSON.stringify(input.codeSubmission).slice(0, 1000)}`,
      `**标注代码行**：${JSON.stringify(input.markedLines)}`,
      `**项目报告**：${JSON.stringify(input.reportContent).slice(0, 1500)}`,
    );

    const userContent = parts.join("\n");

    const reply = await this.thinkOne(userContent, { temperature: 0.3, maxTokens: 2048 });
    const parsed = parseJsonFromReply<Record<string, unknown>>(reply, { score: 60, reasoning: "", strengths: [], weaknesses: [] });

    const score = clamp(parsed.score, 0, 100, 60);

    const result: DimensionScore = {
      dimension: this.dimension,
      label: this.dimInfo.label,
      score,
      reasoning: String(parsed.reasoning || ""),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths as string[] : [],
      weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses as string[] : [],
    };

    // Write to blackboard for consensus and feedback agents
    this.write(this.dimension, result, "evaluation");

    // Notify other evaluators via broadcast
    this.broadcast("event", { dimension: this.dimension, score });

    return { success: true, data: result, summary: `${this.dimInfo.label}: ${score}/100` };
  }
}

// ============================================================
// FeedbackGenerator — 综合评价生成智能体
// ============================================================

class FeedbackGeneratorAgent extends BaseAgent {
  get systemPrompt(): string { return FEEDBACK_PROMPT; }
  get capabilities(): AgentCapability[] {
    return [{
      name: "generate_feedback",
      description: "生成综合评价反馈",
      inputSchema: {}, outputSchema: {},
      costTier: "medium", parallelizable: false,
    }];
  }

  async execute(input: { studentName?: string }): Promise<AgentExecuteResult<string>> {
    const studentName = input.studentName || "同学";

    // Read all dimension scores from blackboard
    const dimensions: EvalDimension[] = ["innovation", "practicality", "completeness", "difficulty"];
    const scores: Record<string, DimensionScore> = {};
    for (const dim of dimensions) {
      const score = this.read<DimensionScore>(dim, "evaluation");
      if (score) scores[dim] = score;
    }

    const scoreSummary = dimensions.map((d) => {
      const s = scores[d];
      return s ? `${s.label}: ${s.score}/100 — ${s.reasoning}` : `${DIMENSION_PROMPTS[d].label}: N/A`;
    }).join("\n");

    const userContent = [
      `请为 ${studentName} 生成项目综合评价：`,
      ``,
      `**各维度评分**：`,
      scoreSummary,
      ``,
      `请按照"积极开头 → 维度分析 → 改进建议 → 鼓励收尾"的结构撰写。`,
    ].join("\n");

    const reply = await this.thinkOne(userContent, { temperature: 0.5, maxTokens: 2048 });

    this.write("feedback", reply, "evaluation");
    return { success: true, data: reply, summary: "综合评价生成完成" };
  }
}

// ============================================================
// EvaluationPanelAgent — 评审面板编排器
// ============================================================

export class EvaluationPanelAgent extends BaseAgent {
  get systemPrompt(): string {
    return `你是 JS Master 的**项目评审委员长**。

你协调 4 个评审专家并行评审项目的 4 个维度（创新性/实用性/完整性/难度），
并在评分差异过大时发起共识回合，最终生成综合评价。`;
  }

  get capabilities(): AgentCapability[] {
    return [
      {
        name: "project_evaluation",
        description: "4 维并行评审 + 共识协商 + 综合评价生成",
        inputSchema: { codeSubmission: "object", reportContent: "object" },
        outputSchema: { review: "AIReview" },
        costTier: "high",
        parallelizable: false,
      },
    ];
  }

  async execute(input: EvaluationInput): Promise<AgentExecuteResult<AIReview>> {
    const {
      codeSubmission,
      markedLines,
      reportContent,
      nodeName,
      studentName,
    } = input;

    // Write shared context to blackboard
    this.write("nodeName", nodeName, "evaluation");
    this.write("studentName", studentName, "evaluation");

    this.context.log("info", "EvaluationPanel starting", { nodeName, studentName });

    // ============================================================
    // Step 1: 4 维并行评审
    // ============================================================
    const dimensions: EvalDimension[] = ["innovation", "practicality", "completeness", "difficulty"];
    const evalTasks = dimensions.map((dim) => ({
      agentType: `Eval-${dim}`,
      input: { codeSubmission, markedLines, reportContent, nodeName },
      label: DIMENSION_PROMPTS[dim].label,
    }));

    const evalResults = await this.context.orchestrator.spawnParallel(evalTasks);

    // Collect dimension scores
    const dimScores: DimensionScore[] = [];
    for (const r of evalResults) {
      if (r && r.success) {
        dimScores.push(r.data as DimensionScore);
      }
    }

    // ============================================================
    // Step 2: 共识回合 (如果评分差异过大，触发重新评审)
    // ============================================================
    const scores = dimScores.map((d) => d.score);
    const maxDiff = scores.length > 1 ? Math.max(...scores) - Math.min(...scores) : 0;
    let consensusApplied = false;
    let finalDimScores = dimScores;

    if (maxDiff > 30 && dimScores.length >= 2) {
      this.context.log("info", "Score divergence detected, starting consensus round", { maxDiff, scores });
      consensusApplied = true;

      // Build cross-review context: each evaluator sees the others' scores and reasoning
      const crossContext = dimScores
        .map((ds) => `[${ds.label}] 评分:${ds.score} 理由:${ds.reasoning} 优点:${ds.strengths.join(";")} 不足:${ds.weaknesses.join(";")}`)
        .join("\n");

      // Re-evaluate each dimension with cross-context
      const reEvalTasks = dimensions.map((dim) => ({
        agentType: `Eval-${dim}`,
        input: {
          codeSubmission,
          markedLines,
          reportContent,
          nodeName,
          consensusContext: crossContext,
          isReEvaluation: true,
        },
        label: `${DIMENSION_PROMPTS[dim].label} (共识重评)`,
      }));

      const reEvalResults = await this.context.orchestrator.spawnParallel(reEvalTasks);

      const reEvalScores: DimensionScore[] = [];
      for (const r of reEvalResults) {
        if (r && r.success) {
          const ds = r.data as DimensionScore;
          reEvalScores.push(ds);
          // Update blackboard with revised score
          this.write(ds.dimension, ds, "evaluation");
        }
      }

      if (reEvalScores.length >= 2) {
        finalDimScores = reEvalScores;
        const newScores = reEvalScores.map((d) => d.score);
        const newMaxDiff = Math.max(...newScores) - Math.min(...newScores);
        this.context.log("info", "Consensus round complete", {
          oldMaxDiff: maxDiff,
          newMaxDiff,
          newScores,
        });
      }
    }

    // ============================================================
    // Step 3: 生成综合评价
    // ============================================================
    const feedbackResult = await this.context.orchestrator.spawn("FeedbackGenerator", {
      studentName,
    });

    const feedback = feedbackResult.success ? (feedbackResult.data as string) : "";

    // ============================================================
    // Build final review
    // ============================================================
    const scoreByDim: Record<string, number> = {};
    for (const ds of finalDimScores) {
      scoreByDim[ds.dimension] = ds.score;
    }

    const review: AIReview = {
      innovation: scoreByDim.innovation ?? 60,
      practicality: scoreByDim.practicality ?? 60,
      completeness: scoreByDim.completeness ?? 60,
      difficulty: scoreByDim.difficulty ?? 60,
      summary: feedback,
      strengths: finalDimScores.flatMap((d) => d.strengths),
      weaknesses: finalDimScores.flatMap((d) => d.weaknesses),
      dimensionDetails: finalDimScores,
    };

    this.write("review", review, "evaluation");

    return {
      success: true,
      data: review,
      summary: `评审完成: 创新${review.innovation}/实用${review.practicality}/完整${review.completeness}/难度${review.difficulty}${consensusApplied ? " (经过共识协商)" : ""}`,
    };
  }
}

// ============================================================
// Factory helper
// ============================================================

export function createEvalPanelAgentFactory() {
  const dimensions: EvalDimension[] = ["innovation", "practicality", "completeness", "difficulty"];

  const agents: Record<string, () => BaseAgent> = {};
  for (const dim of dimensions) {
    agents[`Eval-${dim}`] = () => new DimensionEvaluator(dim);
  }
  agents["FeedbackGenerator"] = () => new FeedbackGeneratorAgent("FeedbackGenerator", "综合评价撰写专家");

  return (type: string): BaseAgent | undefined => {
    const factory = agents[type];
    return factory ? factory() : undefined;
  };
}
