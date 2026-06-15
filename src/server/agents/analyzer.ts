/**
 * Analyzer Agent — 预习数据分析引擎
 * 输入 PreviewSession 原始数据，输出结构化分析 + 学情增量
 *
 * 模式：跟随 profiler.ts — system prompt + sparkChat + JSON 解析
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (LearningPipelineAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { getLlmClient } from "@/server/llm/client";
import {
  buildSystemPrompt,
  buildUserMessage,
} from "@/server/llm/spark";
import { extractJsonString, repairJsonString, clamp } from "@/server/agents/utils";

// ============================================================
// 类型定义
// ============================================================

export interface AnalyzerInput {
  nodeName: string;
  chatMessages: Array<{ role: string; content: string }>;
  quizAnswers: Array<{
    questionIndex?: number;
    answer?: string;
    correct?: boolean;
  }>;
  summary: string;
  markedLines: string[];
}

export interface AnalyzerOutput {
  masteryEstimate: number;                          // 0-100
  strengths: string[];                               // 学生掌握好的方面
  weaknesses: string[];                              // 概念薄弱点
  profileUpdate: Record<string, number>;             // 6 维增量
  struggleTopics: string[];                          // 反复困难的子主题
  recommendedReview: string[];                       // 建议回顾的知识点
  textSummary: string;                               // 人类可读的综合评语
}

// ============================================================
// System Prompt
// ============================================================

const ANALYZER_SYSTEM_PROMPT = `你是一个 JS Master 学情分析专家。你需要分析学生在预习某个 JavaScript 知识点时产生的学习数据，输出一份结构化的学情分析报告。

## 输入数据说明

你会收到以下数据：
- **nodeName**：当前预习的知识点名称
- **chatMessages**：学生与 AI 导师的完整对话记录。注意判断学生的回答质量——是自信准确的，还是在猜测？是否反复问同一个问题？
- **quizAnswers**：预习题目作答。每题包含题干、学生答案、正确答案和正确与否标识。按顺序分析答题模式——是否前面的题做错了、后面的反而做对了（说明在对话中逐渐理解）？
- **summary**：学生用自己的话写的知识点总结。这是检验"真正理解"的关键——能否用简洁准确的语言概括核心概念？还是只是复述资料中的句子？
- **markedLines**：学生在项目中标记为"看不懂"的内容列表。这些标记直接反映了学生的理解盲区。

## 分析要求

### 1. masteryEstimate (0-100)
综合评估学生对该知识点的掌握程度。参考权重：对话质量40% + 题目正确率30% + 总结质量20% + 标记行数10%。

**评分锚定**：
- 90-100: 深刻理解，能用自己的话解释，题目全对，能举一反三
- 70-89: 基本理解，偶有不确定但总体方向正确
- 50-69: 部分理解，有明确的知识空缺，需要巩固
- 30-49: 理解有限，多个核心概念混淆
- 0-29: 基本不理解，需要重新学习

### 2. strengths (字符串数组)
学生表现好的方面，3-5 条。要具体（如"能准确区分 let 和 const 的使用场景"），不要笼统（如"学习态度好"）。

### 3. weaknesses (字符串数组)
学生的概念薄弱点，3-5 条。必须是有针对性的、可操作的（如"对事件冒泡和捕获的触发顺序理解有误"）。

### 4. profileUpdate (6 维增量，-15 ~ +15)
对 6 个维度的增量（正数提升/负数减弱）。每个维度都输出，哪怕没有变化（设为 0）：
- **语法基础(syntax)** — 变量/运算符/流程控制/函数基础
- **编程思维(thinking)** — 算法思维/问题分解/调试能力
- **工程素养(engineering)** — 模块化/设计模式/代码规范
- **知识面广度(breadth)** — 对 JS 生态系统/新特性的了解
- **理解深度(depth)** — 对底层原理（闭包/作用域/原型）的理解
- **学习态度(attitude)** — 积极参与/提问质量/总结认真度

### 5. struggleTopics (字符串数组，可为空)
学生反复出错或明显困惑的具体子主题。例如：["this 指向", "Promise 链式调用"]。

### 6. recommendedReview (字符串数组，可为空)
建议回顾的先修知识点 ID。必须是 JS 基础知识点，建议 0-3 个。例如：["scope", "functions-basic"]。

### 7. textSummary (150-300 字)
一段人类可读的学情综合评语。格式：先概述整体掌握情况，再指出 1-2 个最关键的薄弱点，最后给出改进建议。语气正面鼓励。

## 输出格式

严格输出以下 JSON（不要额外解释）：

\`\`\`json
{
  "masteryEstimate": 72,
  "strengths": ["具体强项1", "具体强项2"],
  "weaknesses": ["具体薄弱点1", "具体薄弱点2"],
  "profileUpdate": {
    "syntax": 2,
    "thinking": -1,
    "engineering": 0,
    "breadth": 3,
    "depth": -2,
    "attitude": 5
  },
  "struggleTopics": [],
  "recommendedReview": ["scope"],
  "textSummary": "综合评语..."
}
\`\`\``;

// ============================================================
// 核心函数
// ============================================================

/**
 * 分析一次预习会话的原始数据
 */
export async function analyzePreviewSession(
  input: AnalyzerInput
): Promise<AnalyzerOutput> {
  const userContent = JSON.stringify(input, null, 2);

  const messages = [
    buildSystemPrompt("学情分析专家", ANALYZER_SYSTEM_PROMPT),
    buildUserMessage(userContent),
  ];

  const reply = await getLlmClient().chat(messages, {
    temperature: 0.3,
    maxTokens: 4096,
  });

  const jsonStr = extractJsonString(reply);
  let parsed: AnalyzerOutput;

  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    try {
      parsed = JSON.parse(repairJsonString(jsonStr));
    } catch {
      parsed = fallbackAnalysis(input, reply);
    }
  }

  // 钳位 + 保证字段存在
  return {
    masteryEstimate: clamp(parsed.masteryEstimate, 0, 100),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [],
    profileUpdate: clampProfileUpdate(parsed.profileUpdate || {}),
    struggleTopics: Array.isArray(parsed.struggleTopics)
      ? parsed.struggleTopics
      : [],
    recommendedReview: Array.isArray(parsed.recommendedReview)
      ? parsed.recommendedReview
      : [],
    textSummary:
      typeof parsed.textSummary === "string"
        ? parsed.textSummary
        : "AI 分析完成，请查看详细数据。",
  };
}

// ============================================================
// 兜底分析（LLM 返回不可解析时的降级逻辑）
// ============================================================

function fallbackAnalysis(
  input: AnalyzerInput,
  _rawReply: string
): AnalyzerOutput {
  let masteryEstimate = 50;

  // 从题目正确率估算
  if (input.quizAnswers.length > 0) {
    const correctCount = input.quizAnswers.filter((q) => q.correct).length;
    const accuracy = correctCount / input.quizAnswers.length;
    masteryEstimate = Math.round(accuracy * 100);
  }

  // 从对话长度和总结质量粗略调整
  const chatLength = input.chatMessages.length;
  if (chatLength > 10 && input.summary.length > 100) {
    masteryEstimate = Math.min(100, masteryEstimate + 10);
  }
  if (input.summary.length < 20) {
    masteryEstimate = Math.max(0, masteryEstimate - 20);
  }

  return {
    masteryEstimate,
    strengths: [],
    weaknesses: [],
    profileUpdate: {
      syntax: 0,
      thinking: 0,
      engineering: 0,
      breadth: 0,
      depth: 0,
      attitude: 0,
    },
    struggleTopics: [],
    recommendedReview: [],
    textSummary: `学情分析完成。基于题目正确率估算掌握度为 ${masteryEstimate}%。建议教师进行人工评估以获取更准确的分析。`,
  };
}

// ============================================================
// 工具函数
// ============================================================

function clampProfileUpdate(
  update: Record<string, number>
): Record<string, number> {
  const DIMS = [
    "syntax",
    "thinking",
    "engineering",
    "breadth",
    "depth",
    "attitude",
  ];
  const result: Record<string, number> = {};
  for (const dim of DIMS) {
    const val = update[dim];
    result[dim] =
      typeof val === "number" ? Math.max(-15, Math.min(15, val)) : 0;
  }
  return result;
}
