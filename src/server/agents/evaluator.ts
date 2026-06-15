/**
 * Evaluator Agent — 项目评价引擎
 * 3 个核心函数：AI 初评 / 最终综合评价 / 个性化项目指导书生成
 *
 * 模式：跟随 profiler.ts 和 analyzer.ts — system prompt + sparkChat + JSON 解析
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (EvaluationPanelAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { getLlmClient } from "@/server/llm/client";
import { buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";
import { parseJsonFromReply, clamp } from "@/server/agents/utils";

// ============================================================
// 类型定义
// ============================================================

export interface AIReview {
  innovation: number;      // 创新性 0-100
  practicality: number;    // 实用性 0-100
  completeness: number;    // 完整性 0-100
  difficulty: number;      // 难度 0-100
  summary: string;         // AI 综述
  strengths: string[];     // 亮点
  weaknesses: string[];    // 不足
}

export interface TeacherReview {
  innovation: number;
  practicality: number;
  completeness: number;
  difficulty: number;
  note?: string;
}

export interface ProjectGuide {
  background: string;      // 项目背景
  objectives: string[];    // 学习目标
  techStack: string[];     // 技术栈
  requirements: string[];  // 功能需求
  deliverables: string[];  // 提交要求
  rubric: Array<{ dimension: string; weight: number; criteria: string }>;
}

// ============================================================
// System Prompts
// ============================================================

const EVALUATOR_SYSTEM_PROMPT = `你是 JS Master 项目评价专家。你需要对学生提交的项目进行 4 维度评分和综合评价。

## 评分维度

1. **创新性 (innovation)**：解决方案的新颖程度、是否采用了独特的思路或技术组合
2. **实用性 (practicality)**：项目是否解决了一个真实的问题、代码是否可运行和可维护
3. **完整性 (completeness)**：功能是否全部实现、边界情况和错误处理是否到位
4. **难度 (difficulty)**：项目相对于学生水平的挑战程度（太简单或太难都适当扣分）

每维 0-100 分。

## 评价要点

- 结合学生的知识掌握度判断难度是否合适
- 标记为"不懂"的代码行反映的知识盲区需要特别关注
- 项目报告的总结收获部分反映了学生的真实理解深度

## 输出格式

\`\`\`json
{
  "innovation": 75,
  "practicality": 80,
  "completeness": 70,
  "difficulty": 65,
  "summary": "综合评价综述...",
  "strengths": ["亮点1", "亮点2"],
  "weaknesses": ["不足1", "不足2"]
}
\`\`\``;

const FEEDBACK_SYSTEM_PROMPT = `你是 JS Master 教学反馈专家。你需要结合 AI 初步评分和教师的最终评分，为学生生成一份有建设性的项目评价反馈。

## 反馈要求

1. **正面开头**：先肯定学生的努力和项目的亮点
2. **逐维度分析**：引用 4 个维度的评分（创新性/实用性/完整性/难度），解释得分理由
3. **改进建议**：给出 2-3 条具体、可操作的改进方向
4. **鼓励收尾**：用正面语气结尾，激励学生继续进步

## 语气
鼓励、专业、具体。用中文，代码术语保留英文。200-400 字。`;

const GUIDE_SYSTEM_PROMPT = `你是 JS Master 项目指导书生成专家。你需要根据学生的知识掌握情况，为指定 JavaScript 知识点生成一个个性化的实践项目。

## 设计原则

1. **难度匹配**：根据学生的 knowledgeScores 确定项目难度范围
   - 基础较弱的 (<40分)：项目以补基础为主，多给骨架代码和注释
   - 中等 (40-70分)：标准项目，适当留白让学生自己实现
   - 较强的 (>70分)：挑战性项目，运用更丰富的知识点和设计模式
2. **与预习关联**：参考预习分析结果，针对学生的薄弱点设计对应的练习
3. **实际场景**：项目应该是真实可用的东西（如待办事项、计算器、数据展示页）
4. **JS 核心能力**：重点考察变量/函数/DOM/事件/异步等核心技能

## 项目指导书格式

\`\`\`json
{
  "background": "项目背景说明（1段话）",
  "objectives": ["学习目标1", "学习目标2", "学习目标3"],
  "techStack": ["用到的知识点列表"],
  "requirements": ["功能需求1", "功能需求2", "功能需求3", "..."],
  "deliverables": ["提交物要求"],
  "rubric": [
    { "dimension": "评分维度", "weight": 25, "criteria": "评分标准" }
  ]
}
\`\`\`

注意：rubric 必须恰好包含 4 个维度，权重之和为 100。`;

// ============================================================
// 1. AI 初评
// ============================================================

export async function evaluateProject(input: {
  codeSubmission: Record<string, unknown>;
  markedLines: Array<{ line: number; snippet: string; reason: string }>;
  reportContent: Record<string, unknown>;
  nodeName: string;
}): Promise<AIReview> {
  const userContent = JSON.stringify(input, null, 2);

  const messages = [
    buildSystemPrompt("项目评价专家", EVALUATOR_SYSTEM_PROMPT),
    buildUserMessage(userContent),
  ];

  const reply = await getLlmClient().chat(messages, { temperature: 0.3, maxTokens: 4096 });

  const parsed = parseJsonFromReply<AIReview>(reply, {} as AIReview);
  return {
    innovation: clamp(parsed.innovation, 0, 100),
    practicality: clamp(parsed.practicality, 0, 100),
    completeness: clamp(parsed.completeness, 0, 100),
    difficulty: clamp(parsed.difficulty, 0, 100),
    summary: typeof parsed.summary === "string" ? parsed.summary : "AI 初评完成。",
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [],
  };
}

// ============================================================
// 2. 综合评价反馈
// ============================================================

export async function generateFinalFeedback(input: {
  aiReview: AIReview;
  teacherReview: TeacherReview;
  nodeName: string;
  studentName?: string;
}): Promise<string> {
  const userContent = JSON.stringify(input, null, 2);

  const messages = [
    buildSystemPrompt("教学反馈专家", FEEDBACK_SYSTEM_PROMPT),
    buildUserMessage(userContent),
  ];

  const reply = await getLlmClient().chat(messages, { temperature: 0.5, maxTokens: 2048 });
  return reply.trim();
}

// ============================================================
// 3. 个性化项目指导书
// ============================================================


export async function generateProjectGuide(input: {
  nodeName: string;
  knowledgeScores: Record<string, number | null>;
  previewAnalysis?: {
    strengths?: string[];
    weaknesses?: string[];
    struggleTopics?: string[];
    masteryEstimate?: number;
  } | null;
}): Promise<ProjectGuide> {
  const userContent = JSON.stringify(input, null, 2);

  const messages = [
    buildSystemPrompt("项目指导书生成专家", GUIDE_SYSTEM_PROMPT),
    buildUserMessage(userContent),
  ];

  const reply = await getLlmClient().chat(messages, { temperature: 0.7, maxTokens: 4096 });

  const parsed = parseJsonFromReply<ProjectGuide>(reply, {} as ProjectGuide);

  return {
    background:
      typeof parsed.background === "string"
        ? parsed.background
        : "请根据以下需求完成项目开发。",
    objectives: Array.isArray(parsed.objectives) ? parsed.objectives : [],
    techStack: Array.isArray(parsed.techStack) ? parsed.techStack : [],
    requirements: Array.isArray(parsed.requirements) ? parsed.requirements : [],
    deliverables: Array.isArray(parsed.deliverables)
      ? parsed.deliverables
      : ["源码文件", "项目报告"],
    rubric: Array.isArray(parsed.rubric) ? parsed.rubric : [],
  };
}

// ============================================================
// 工具函数（已迁移至 @/server/agents/utils）
// ============================================================
