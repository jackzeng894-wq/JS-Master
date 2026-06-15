/**
 * ReportWriter Agent — 教师自定义报告生成
 *
 * 根据学生的学习数据生成结构化报告（Markdown 格式），
 * 用于家长沟通、教学管理等场景。
 *
 * 支持三种报告类型：
 * - individual: 单个学生详细报告
 * - class: 全班概览报告
 * - comparison: 学生对比报告
 */

import { getLlmClient } from "@/server/llm/client";
import { buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";
import { extractJsonString, repairJsonString } from "@/server/agents/utils";

// ============================================================
// 类型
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

export type ReportInput = IndividualReportInput | ClassReportInput;

// ============================================================
// System Prompt
// ============================================================

export const REPORT_SYSTEM_PROMPT = `你是 JS Master 的**学习报告生成专家**（ReportWriter Agent）。

## 你的职责
根据提供的学生学习数据，生成结构化、专业的 Markdown 格式学习报告。

## 报告结构
每份报告包含以下章节：
1. **学习概况**：学生基本信息、当前层级、整体进度
2. **知识掌握分析**：各知识点掌握度对比，强项与弱项，与班级均值的对比
3. **学习行为分析**：学习频率、活跃度、关键行为事件时间线
4. **薄弱点深度分析**：对每个薄弱知识点给出具体原因分析和补救建议
5. **改进建议**：针对性的学习建议（按优先级排列）
6. **教师评语区**：留空供教师手写补充

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON）：
{
  "title": "报告标题",
  "sections": [
    { "heading": "章节标题", "body": "章节正文（Markdown格式）" },
    ...
  ]
}

## 写作要求
- 使用 Markdown 格式（标题、列表、表格、引用等）
- 数据用表格呈现，便于阅读
- 语气专业但温暖，有建设性
- 每个章节 150-300 字
- 对薄弱点给出具体、可操作的建议
- 在改进建议中使用优先级标注（🔴高/🟡中/🟢低）`;

// ============================================================
// 核心函数
// ============================================================

/**
 * 生成学习报告
 */
export async function generateReport(input: ReportInput): Promise<ReportOutput> {
  const userPrompt = buildReportPrompt(input);

  try {
    const messages = [
      buildSystemPrompt("学习报告生成专家", REPORT_SYSTEM_PROMPT),
      buildUserMessage(userPrompt),
    ];

    const reply = await getLlmClient().chat(messages, {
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

    return {
      title: String(parsed.title || "学习报告"),
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      generatedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error("[ReportWriter] 报告生成失败:", error);
    throw new Error(
      `报告生成失败: ${error instanceof Error ? error.message : "未知错误"}`
    );
  }
}

/**
 * 根据输入类型构建报告 prompt
 */
function buildReportPrompt(input: ReportInput): string {
  if (input.type === "individual") {
    return buildIndividualPrompt(input);
  }
  return buildClassPrompt(input);
}

function buildIndividualPrompt(input: IndividualReportInput): string {
  const { studentName, knowledgeScores, profile, classAvg, focusAreas } = input;

  let prompt = `请为以下学生生成**个人学习报告**：

**学生姓名**：${studentName}
**学习层级**：${profile.knowledgeLevel || "未设置"}
**当前进度**：已完成 ${profile.completedCount || 0} 个知识点（总计 ${profile.totalCount || 18} 个）`;

  // 知识点掌握度
  const scoreEntries = Object.entries(knowledgeScores).filter(
    ([, v]) => v !== null && v !== undefined
  );
  if (scoreEntries.length > 0) {
    const scoreTable = scoreEntries
      .sort(([, a], [, b]) => (a ?? 0) - (b ?? 0))
      .map(([k, v]) => {
        const avg = classAvg[k] !== undefined ? ` (班均: ${classAvg[k]}%)` : "";
        return `| ${k} | ${v}%${avg} |`;
      })
      .join("\n");

    prompt += `\n\n**知识点掌握度**（按分数升序）：\n| 知识点 | 掌握度 |\n|--------|--------|\n${scoreTable}`;
  }

  // 薄弱点
  const weakBelow60 = scoreEntries.filter(([, v]) => (v ?? 0) < 60);
  if (weakBelow60.length > 0) {
    prompt += `\n\n**需重点关注的薄弱点（<60%）**：${weakBelow60.map(([k]) => k).join("、")}`;
  }

  if (focusAreas && focusAreas.length > 0) {
    prompt += `\n\n**教师指定的重点关注领域**：${focusAreas.join("、")}`;
  }

  return prompt;
}

function buildClassPrompt(input: ClassReportInput): string {
  const { students, currentNodeName, focusAreas } = input;

  let prompt = `请为以下班级生成**全班学习概览报告**：

**班级人数**：${students.length} 人`;

  if (currentNodeName) {
    prompt += `\n**当前教学进度**：${currentNodeName}`;
  }

  // 学生概览表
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
