/**
 * 画像智能体 (Profiler Agent)
 *
 * 通过对话式交互构建学生 6 维动态画像
 * 维度：知识点掌握度 | 薄弱点 | 学习进度 | 学习频率 | 资源偏好 | 近期关注
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (LearningPipelineAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { getLlmClient } from "@/server/llm/client";
import { buildSystemPrompt, buildUserMessage, buildAssistantMessage } from "@/server/llm/spark";
import { extractJsonString, repairJsonString } from "@/server/agents/utils";

// ============================================================
// 类型
// ============================================================

export interface StudentProfileData {
  knowledgeLevel: "beginner" | "intermediate" | "advanced";
  weakPoints: string[];
  progress: {
    completed: string[];
    current: string;
    next: string[];
  };
  learningFrequency: {
    avgDailyMinutes: number;
    activeDaysPerWeek: number;
    lastActiveAt: string;
  };
  resourcePreference: {
    document: number;
    video: number;
    practice: number;
  };
  recentInterests: string[];
}

interface ProfileConversationState {
  stage: "greeting" | "experience" | "goals" | "preferences" | "review";
  collectedInfo: Partial<{
    hasJavascriptExperience: boolean;
    monthsOfExperience: number;
    knownTopics: string[];
    selfRatedLevel: string;
    learningGoal: string;
    dailyTimeAvailable: string;
    preferredStyle: string;
    interests: string[];
  }>;
}

const PROFILE_SYSTEM_PROMPT = `你是 JS Master 学习平台的**学习画像构建顾问**。

## 你的任务
通过友好的自然语言对话，逐步了解学生的学习背景和需求，构建一份个性化学习画像。

## 对话流程（引导但不机械）
1. **问候** — 打招呼，询问 JS 学习经历
2. **基础摸底** — 了解当前水平：学过哪些知识点？写过项目吗？
3. **目标探索** — 想达到什么水平？有什么具体目标？（面试/项目/系统学习）
4. **习惯了解** — 每天能投入多少时间？喜欢看文档还是动手写代码？
5. **画像确认** — 总结你了解到的信息，让学生确认

## 规则
- 每次对话只问 1-2 个问题，不要连珠炮
- 用轻松友好的语气，像朋友聊天不是填表格
- 从学生的回答中提取关键信息
- 如果学生跳过某个问题，不要追问，灵活跳到下一个
- 当收集到足够信息后（至少 3 轮对话），在回复末尾附加一个 JSON 画像数据
- JSON 放在 \`\`\`json\n{\n...\n}\n\`\`\` 代码块中

## 输出画像 JSON 格式
{
  "knowledgeLevel": "beginner|intermediate|advanced",
  "knownTopics": ["已知道的知识点ID"],
  "weakPointsGuess": ["可能薄弱的知识点ID"],
  "learningGoal": "学习目标描述",
  "dailyMinutes": 45,
  "resourcePreference": {"document": 0.7, "video": 0.3, "practice": 0.8},
  "interests": ["兴趣关键词"]
}

## 知识点 ID 参考
variables, operators, control-flow, functions-basic, dom-basics, events,
scope, closure, prototype, async-basics, promise, es6-features, modules,
event-loop, v8-engine, performance, design-patterns, typescript`;

// ============================================================
// 画像构建对话
// ============================================================

export async function profilerChat(
  messageHistory: { role: "user" | "assistant"; content: string }[],
  existingProfile?: StudentProfileData | null
): Promise<{ reply: string; profile?: StudentProfileData }> {
  const intro = existingProfile
    ? "学生已有基础画像，请在这个基础上更新画像信息。"
    : "这是一个新学生，请从头开始构建画像。";

  const messages = [
    buildSystemPrompt("学习画像构建顾问", intro + "\n" + PROFILE_SYSTEM_PROMPT),
    ...messageHistory.map((m) =>
      m.role === "user" ? buildUserMessage(m.content) : buildAssistantMessage(m.content)
    ),
  ];

  const reply = await getLlmClient().chat(messages, { temperature: 0.7, maxTokens: 2048 });

  // 尝试从回复中提取 JSON 画像
  let profile: StudentProfileData | undefined;
  const jsonStr = extractJsonString(reply);
  try {
    const parsed = JSON.parse(jsonStr);
    profile = convertToProfileData(parsed, existingProfile);
  } catch {
    try {
      const parsed = JSON.parse(repairJsonString(jsonStr));
      profile = convertToProfileData(parsed, existingProfile);
    } catch {
      // JSON 解析失败，忽略
    }
  }

  return { reply, profile };
}

// ============================================================
// 辅助
// ============================================================

function convertToProfileData(
  raw: Record<string, unknown>,
  existing?: StudentProfileData | null
): StudentProfileData {
  const level = (raw.knowledgeLevel as string) || "beginner";
  const knownTopics = (raw.knownTopics as string[]) || [];

  return {
    knowledgeLevel: level as StudentProfileData["knowledgeLevel"],
    weakPoints: (raw.weakPointsGuess as string[]) || [],
    progress: {
      completed: knownTopics,
      current: knownTopics.length > 0 ? knownTopics[knownTopics.length - 1] : "variables",
      next: [],
    },
    learningFrequency: {
      avgDailyMinutes: (raw.dailyMinutes as number) || existing?.learningFrequency.avgDailyMinutes || 30,
      activeDaysPerWeek: existing?.learningFrequency.activeDaysPerWeek || 5,
      lastActiveAt: new Date().toISOString(),
    },
    resourcePreference: (raw.resourcePreference as StudentProfileData["resourcePreference"]) || {
      document: 0.7,
      video: 0.5,
      practice: 0.9,
    },
    recentInterests: (raw.interests as string[]) || [],
  };
}
