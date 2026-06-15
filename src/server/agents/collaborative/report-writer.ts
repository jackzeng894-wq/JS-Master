/**
 * ReportWriterAgent — 学习报告生成智能体（协作版）
 *
 * 根据学生的学习数据生成结构化报告（Markdown 格式），
 * 用于家长沟通、教学管理等场景。
 *
 * 支持三种报告类型：
 * - individual: 单个学生详细报告
 * - class: 全班概览报告
 * - comparison: 学生对比报告
 *
 * 协作模式：
 * - 通过 BaseAgent.thinkOne() 调用 LLM 生成报告
 * - 输出写入 Blackboard "report-writer" 命名空间
 * - 可由 Orchestrator 编排，或独立 spawn 使用
 */

import { BaseAgent } from "@/server/agents/runtime/base";
import type {
  AgentExecuteResult,
  AgentCapability,
} from "@/server/agents/runtime/types";
import { extractJsonString, repairJsonString } from "@/server/agents/utils";
import { REPORT_SYSTEM_PROMPT } from "@/server/agents/report-writer";

// ============================================================
// 类型（与 report-writer.ts 共享，避免循环依赖故此重复定义）
// ============================================================

export type ReportType = "individual" | "class" | "comparison";

export interface ReportSection {
  heading: string;
  body: string;
}

export interface ReportOutput {
  title: string;
  sections: ReportSection[];
  generatedAt: string;
}

export interface IndividualReportInput {
  type: "individual";
  studentName: string;
  knowledgeScores: Record<string, number>;
  profile: Record<string, unknown>;
  learningRecords: Array<{ action: string; nodeId: string; createdAt: string }>;
  classAvg: Record<string, number>;
  focusAreas?: string[];
}

export interface ClassReportInput {
  type: "class";
  students: Array<{
    name: string;
    level: string;
    completedCount: number;
    totalCount: number;
    weakPoints: string[];
  }>;
  currentNodeName?: string;
  focusAreas?: string[];
}

export interface ComparisonReportInput {
  type: "comparison";
  studentAName: string;
  studentBName: string;
  studentA: {
    knowledgeScores: Record<string, number>;
    profile: Record<string, unknown>;
    weakPoints: string[];
  };
  studentB: {
    knowledgeScores: Record<string, number>;
    profile: Record<string, unknown>;
    weakPoints: string[];
  };
  focusAreas?: string[];
}

export type ReportWriterInput =
  | IndividualReportInput
  | ClassReportInput
  | ComparisonReportInput;

// ============================================================
// ReportWriterAgent
// ============================================================

export class ReportWriterAgent extends BaseAgent {
  constructor(type = "ReportWriter", role = "学习报告生成专家") {
    super(type, role);
  }

  get systemPrompt(): string {
    return "你是 JS Master 的学习报告生成专家，负责根据学生数据生成结构化、专业的 Markdown 格式学习报告。支持 individual（个人）、class（班级）、comparison（对比）三种报告类型。";
  }

  get capabilities(): AgentCapability[] {
    return [
      {
        name: "generate_report",
        description: "根据学生数据生成结构化学习报告，支持个人/班级/对比三种类型",
        inputSchema: {
          type: "string — individual | class | comparison",
          studentName: "string (individual/class)",
          knowledgeScores: "Record<string, number>",
          profile: "Record<string, unknown>",
          classAvg: "Record<string, number>",
        },
        outputSchema: {
          title: "string",
          sections: "Array<{ heading: string; body: string }>",
          generatedAt: "string (ISO date)",
        },
        costTier: "medium",
        parallelizable: true,
      },
    ];
  }

  async execute(
    input: ReportWriterInput
  ): Promise<AgentExecuteResult<ReportOutput>> {
    const userPrompt = this.buildReportPrompt(input);

    try {
      const reply = await this.thinkOne(userPrompt, {
        temperature: 0.5,
        maxTokens: 4096,
      });

      const cleanJson = extractJsonString(reply);

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(cleanJson);
      } catch {
        parsed = JSON.parse(repairJsonString(cleanJson));
      }

      const output: ReportOutput = {
        title: String(parsed.title || "学习报告"),
        sections: Array.isArray(parsed.sections) ? parsed.sections : [],
        generatedAt: new Date().toISOString(),
      };

      // 写入 Blackboard 供其他 Agent 或路由读取
      this.write("output", output, "report-writer");

      const sectionCount = output.sections.length;
      return {
        success: true,
        data: output,
        summary: `报告生成完成：${output.title}，共 ${sectionCount} 个章节`,
      };
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "未知错误";
      this.context.log("error", `[ReportWriter] 报告生成失败: ${msg}`);
      return {
        success: false,
        data: { title: "报告生成失败", sections: [], generatedAt: new Date().toISOString() },
        error: `报告生成失败: ${msg}`,
      };
    }
  }

  // ============================================================
  // Prompt 构建（复用 legacy report-writer.ts 的逻辑）
  // ============================================================

  private buildReportPrompt(input: ReportWriterInput): string {
    switch (input.type) {
      case "individual":
        return this.buildIndividualPrompt(input);
      case "comparison":
        return this.buildComparisonPrompt(input);
      default:
        return this.buildClassPrompt(input);
    }
  }

  private buildIndividualPrompt(input: IndividualReportInput): string {
    const { studentName, knowledgeScores, profile, classAvg, focusAreas } =
      input;

    let prompt = `请为以下学生生成**个人学习报告**：

**学生姓名**：${studentName}
**学习层级**：${profile.knowledgeLevel || "未设置"}
**当前进度**：已完成 ${profile.completedCount || 0} 个知识点（总计 ${profile.totalCount || 18} 个）`;

    const scoreEntries = Object.entries(knowledgeScores).filter(
      ([, v]) => v !== null && v !== undefined
    );
    if (scoreEntries.length > 0) {
      const scoreTable = scoreEntries
        .sort(([, a], [, b]) => (a ?? 0) - (b ?? 0))
        .map(([k, v]) => {
          const avg =
            classAvg[k] !== undefined ? ` (班均: ${classAvg[k]}%)` : "";
          return `| ${k} | ${v}%${avg} |`;
        })
        .join("\n");

      prompt += `\n\n**知识点掌握度**（按分数升序）：\n| 知识点 | 掌握度 |\n|--------|--------|\n${scoreTable}`;
    }

    const weakBelow60 = scoreEntries.filter(([, v]) => (v ?? 0) < 60);
    if (weakBelow60.length > 0) {
      prompt += `\n\n**需重点关注的薄弱点（<60%）**：${weakBelow60.map(([k]) => k).join("、")}`;
    }

    if (focusAreas && focusAreas.length > 0) {
      prompt += `\n\n**教师指定的重点关注领域**：${focusAreas.join("、")}`;
    }

    return prompt;
  }

  private buildClassPrompt(input: ClassReportInput): string {
    const { students, currentNodeName, focusAreas } = input;

    let prompt = `请为以下班级生成**全班学习概览报告**：

**班级人数**：${students.length} 人`;

    if (currentNodeName) {
      prompt += `\n**当前教学进度**：${currentNodeName}`;
    }

    const studentTable = students
      .map(
        (s) =>
          `| ${s.name} | ${s.level} | ${s.completedCount}/${s.totalCount} | ${s.weakPoints.join("、") || "无"} |`
      )
      .join("\n");

    prompt += `\n\n**学生概览**：\n| 姓名 | 层级 | 进度 | 薄弱点 |\n|------|------|------|--------|\n${studentTable}`;

    if (focusAreas && focusAreas.length > 0) {
      prompt += `\n\n**教师指定的重点关注领域**：${focusAreas.join("、")}`;
    }

    return prompt;
  }

  /**
   * comparison 类型 — legacy report-writer.ts 声明了但未实现。
   * 这里补齐：生成两个学生的并排对比报告。
   */
  private buildComparisonPrompt(input: ComparisonReportInput): string {
    const { studentAName, studentBName, studentA, studentB, focusAreas } =
      input;

    let prompt = `请为以下两位学生生成**学习对比报告**：

**学生 A**：${studentAName}
- 学习层级：${studentA.profile.knowledgeLevel || "未设置"}
- 薄弱点：${studentA.weakPoints.join("、") || "无"}

**学生 B**：${studentBName}
- 学习层级：${studentB.profile.knowledgeLevel || "未设置"}
- 薄弱点：${studentB.weakPoints.join("、") || "无"}`;

    // 知识点对比表
    const allNodes = new Set([
      ...Object.keys(studentA.knowledgeScores),
      ...Object.keys(studentB.knowledgeScores),
    ]);
    if (allNodes.size > 0) {
      const comparisonTable = Array.from(allNodes)
        .sort()
        .map((node) => {
          const a = studentA.knowledgeScores[node] ?? "-";
          const b = studentB.knowledgeScores[node] ?? "-";
          const diff =
            typeof a === "number" && typeof b === "number"
              ? ` (差: ${(a - b).toFixed(0)})`
              : "";
          return `| ${node} | ${a}% | ${b}%${diff} |`;
        })
        .join("\n");

      prompt += `\n\n**知识点掌握度对比**：\n| 知识点 | ${studentAName} | ${studentBName} |\n|--------|-------------|-------------|\n${comparisonTable}`;
    }

    if (focusAreas && focusAreas.length > 0) {
      prompt += `\n\n**教师指定的重点关注领域**：${focusAreas.join("、")}`;
    }

    prompt += `\n\n请在报告中包含以下对比维度：
1. 综合能力对比（基于6维画像）
2. 知识点掌握度差异分析
3. 各自优势领域和薄弱领域
4. 针对性建议（分别给两位学生）`;

    return prompt;
  }
}
