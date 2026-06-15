/**
 * Bridge Agent — 教师推送补救练习
 *
 * 当教师对某个学生点击"推送"时，Bridge Agent 分析学生的薄弱点，
 * 生成针对性的补救资源包（迷你讲义 + 练习题 + 个性化鼓励消息）。
 *
 * 输出通过 API 存储为 GeneratedResource + LearningRecord，
 * 学生端在资源面板中看到带"教师推送"标记的卡片。
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (LearningPipelineAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { getLlmClient } from "@/server/llm/client";
import { buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";
import { extractJsonString, repairJsonString } from "@/server/agents/utils";

// ============================================================
// 类型
// ============================================================

export interface BridgeInput {
  studentName: string;
  weakPoints: string[];
  knowledgeScores: Record<string, number>;
  nodeName?: string;          // 教师当前进度的知识点
  customMessage?: string;     // 教师自定义附言
}

export interface BridgeOutput {
  /** 目标知识点 ID（最薄弱的那个） */
  targetNodeId: string;
  /** 迷你讲义（markdown） */
  resourceContent: string;
  /** 针对性练习题（JSON 字符串） */
  exerciseContent: string;
  /** 个性化鼓励消息 */
  personalMessage: string;
  /** 优先级 */
  priority: "urgent" | "normal" | "suggestion";
}

// ============================================================
// System Prompt
// ============================================================

const BRIDGE_SYSTEM_PROMPT = `你是 JS Master 的**补救教学推送专家**（Bridge Agent）。

## 你的职责
教师发现某位学生在某些知识点上存在薄弱环节，你负责生成一份"推送补救包"，
帮助学生在课后进行针对性强化学习。

## 推送包内容要求
1. **迷你讲义**：用最简单易懂的语言重新讲解该知识点，配合生活化比喻和简单代码示例。控制在 300-500 字。
2. **练习题**：3 道由易到难的练习题，每题包含题目、选项（如有）、正确答案、简短解析。输出为 JSON 格式。
3. **鼓励消息**：一段 2-3 句话的个性化鼓励，称呼学生名字，语气温暖但不夸张。

## 优先级判断
- **urgent**：分数 < 30，核心前置知识薄弱，严重影响后续学习
- **normal**：分数 30-60，需要巩固但可以边学边补
- **suggestion**：分数 60-80，扩展提升建议

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON，不要有其他文字）：
{
  "targetNodeId": "知识点ID",
  "resourceContent": "迷你讲义（Markdown格式，300-500字）",
  "exerciseContent": "JSON字符串化的练习题数组",
  "personalMessage": "个性化鼓励消息",
  "priority": "urgent|normal|suggestion"
}`;

// ============================================================
// 核心函数
// ============================================================

/**
 * 生成教师推送补救包
 */
export async function generatePushPackage(input: BridgeInput): Promise<BridgeOutput> {
  const { studentName, weakPoints, knowledgeScores, nodeName, customMessage } = input;

  // 构建用户提示
  let userPrompt = `请为以下学生生成推送补救包：

**学生姓名**：${studentName}
**薄弱知识点**：${weakPoints.join("、") || "暂无明确薄弱点"}`;

  // 附加知识点掌握度
  const scoreEntries = Object.entries(knowledgeScores).filter(
    ([, v]) => v !== null && v !== undefined
  );
  if (scoreEntries.length > 0) {
    const scoreList = scoreEntries
      .sort(([, a], [, b]) => (a ?? 0) - (b ?? 0))
      .slice(0, 8)
      .map(([k, v]) => `  ${k}: ${v}%`)
      .join("\n");
    userPrompt += `\n\n**知识点掌握度（分数最低的优先）**：\n${scoreList}`;
  }

  if (nodeName) {
    userPrompt += `\n\n**教师当前教学进度**：${nodeName}（推送内容最好与当前进度相关）`;
  }

  if (customMessage) {
    userPrompt += `\n\n**教师附言**：${customMessage}`;
  }

  try {
    const messages = [
      buildSystemPrompt("补救教学推送专家", BRIDGE_SYSTEM_PROMPT),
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
      targetNodeId: String(parsed.targetNodeId || weakPoints[0] || ""),
      resourceContent: String(parsed.resourceContent || ""),
      exerciseContent: String(parsed.exerciseContent || "[]"),
      personalMessage: String(parsed.personalMessage || ""),
      priority: (["urgent", "normal", "suggestion"] as string[]).includes(String(parsed.priority))
        ? (parsed.priority as "urgent" | "normal" | "suggestion")
        : "normal",
    };
  } catch (error) {
    console.error("[Bridge Agent] 生成推送失败:", error);
    throw new Error(`Bridge Agent 生成失败: ${error instanceof Error ? error.message : "未知错误"}`);
  }
}
