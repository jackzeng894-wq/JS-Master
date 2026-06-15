/**
 * POST /api/agent/chat
 *
 * 学生对话 API — 根据对话上下文自动路由到 Profiler / Tutor / Planner
 * 返回 SSE 流式响应
 */

import { NextRequest } from "next/server";
import { sparkChatStream, buildSystemPrompt, buildUserMessage, buildAssistantMessage } from "@/server/llm/spark";
import { profilerChat } from "@/server/agents/profiler";
import { PLANNER_SYSTEM_PROMPT, buildPlannerContext } from "@/server/agents/planner";
import { TUTOR_SYSTEM_PROMPT } from "@/server/agents/tutor";
import { sendSSE } from "@/lib/api";

// ============================================================
// 意图检测
// ============================================================

function detectIntent(
  message: string,
  hasProfile: boolean
): "profile_build" | "ask_question" | "generate_resource" | "plan_path" {
  if (!hasProfile) return "profile_build";

  const lower = message.toLowerCase();
  if (
    lower.includes("生成") ||
    lower.includes("资源") ||
    lower.includes("题目") ||
    lower.includes("练习") ||
    lower.includes("导图") ||
    lower.includes("视频") ||
    lower.includes("实操") ||
    lower.includes("文档")
  ) {
    return "generate_resource";
  }

  if (
    lower.includes("路径") ||
    lower.includes("规划") ||
    lower.includes("下一步") ||
    lower.includes("先学") ||
    lower.includes("计划")
  ) {
    return "plan_path";
  }

  return "ask_question";
}

// ============================================================
// init 模式 — AI 主动打招呼
// ============================================================

async function handleInit(params: {
  hasProfile: boolean;
  scores?: Record<string, number | null>;
  level?: string;
}) {
  const { hasProfile, scores, level } = params;

  let systemPrompt: string;
  let agentName: string;

  if (hasProfile) {
    // 有画像 → 基于画像的个性化开场白
    agentName = "Tutor";
    const scoreEntries = scores ? Object.entries(scores).filter(([, v]) => v !== null) : [];
    const weakPoints = scoreEntries.filter(([, v]) => (v ?? 0) < 60).map(([k]) => k);
    const strongPoints = scoreEntries.filter(([, v]) => (v ?? 0) >= 80).map(([k]) => k);

    systemPrompt = `你是 JS Master 的**智能学习导师**。学生刚刚打开对话界面，你需要主动打招呼并引导学习。

## 学生画像
- 当前水平：${level === "beginner" ? "初级" : level === "intermediate" ? "中级" : "高级"}
${strongPoints.length > 0 ? `- 已掌握知识点：${strongPoints.join("、")}` : ""}
${weakPoints.length > 0 ? `- 薄弱知识点：${weakPoints.join("、")}` : ""}

## 你的开场白
1. **问候** — 根据当前时间打招呼（如"早上好"、"下午好"）
2. **回顾** — 简要提及学生已掌握的知识点，给予肯定
3. **引导** — 基于薄弱点或当前水平，推荐 1-2 个下一步可以学习的方向
4. **邀请** — 最后以开放式问题结束，邀请学生提出具体需求

## 规则
- 保持在 3-5 句话以内
- 语气自然友好，像真人导师
- 不要列出一大串知识点名称，挑最关键的说
- 如果学生没有薄弱点，则鼓励挑战更高难度的内容
- 用中文`;
  } else {
    // 无画像 → 画像构建对话（首次使用）
    agentName = "Profiler";
    systemPrompt = `你是 JS Master 学习平台的**学习顾问（Profiler）**。

学生刚刚打开对话界面，这是你们的第一次对话。你需要主动打招呼，通过友好的聊天逐步了解学生的学习背景。

## 你的开场白
1. **欢迎** — 热情欢迎学生来到 JS Master
2. **自我介绍** — 简短介绍你是谁、能帮什么
3. **第一个问题** — 问一个轻松的问题（如"你之前学过编程吗？"或"对 JavaScript 了解多少？"）
4. **引导** — 告诉学生可以随时提问或开始学习

## 规则
- 语气轻松友好
- 只问 1-2 个问题
- 保持 3-5 句话
- 用中文`;
  }

  const allMessages = [buildSystemPrompt(agentName, systemPrompt)];

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(controller, JSON.stringify({ type: "agent", agent: agentName, intent: "greeting" }));

        let fullText = "";
        for await (const chunk of sparkChatStream(allMessages, {
          temperature: 0.7,
          maxTokens: 1024,
        })) {
          fullText += chunk;
          sendSSE(controller, JSON.stringify({ type: "token", token: chunk }));
        }

        sendSSE(controller, JSON.stringify({ type: "done", agent: agentName }));
      } catch (error) {
        sendSSE(controller, JSON.stringify({ type: "error", message: String(error) }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

// ============================================================
// POST Handler
// ============================================================

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response('{"error":"请求体格式错误，需要有效 JSON"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages, hasProfile, scores, level, init } = body as {
    messages?: { role: "user" | "assistant"; content: string }[];
    hasProfile?: boolean;
    scores?: Record<string, number | null>;
    level?: string;
    init?: boolean;
  };

  // init 模式：AI 主动发起第一句对话（学生进入对话时触发）
  if (init) {
    return handleInit({ hasProfile: !!hasProfile, scores, level });
  }

  if (!messages || !Array.isArray(messages)) {
    return new Response('{"error":"缺少有效的 messages 数组"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const lastUserMsg = messages.filter((m) => m.role === "user").pop();
  if (!lastUserMsg) {
    return new Response('{"error":"no user message"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const intent = detectIntent(lastUserMsg.content, !!hasProfile);

  // 创建 ReadableStream 用于 SSE
  const stream = new ReadableStream({
    async start(controller) {
      try {
        // 告知前端当前 Agent
        const agentName =
          intent === "profile_build"
            ? "Profiler"
            : intent === "plan_path"
            ? "Planner"
            : intent === "generate_resource"
            ? "Generator"
            : "Tutor";

        sendSSE(controller, JSON.stringify({ type: "agent", agent: agentName, intent }));

        // 构建 System Prompt
        let systemPrompt = "";
        if (intent === "profile_build") {
          systemPrompt = `你是 JS Master 学习平台的**学习画像构建顾问**。

## 你的任务
通过友好的自然语言对话，逐步了解学生的学习背景，构建学习画像。

## 对话流程
1. **问候** — 打招呼，询问是否学过编程、有没有 JS 基础
2. **摸底** — 了解当前水平：学过哪些知识点
3. **目标** — 学习目标是什么（面试/项目/系统学习）
4. **习惯** — 每天能学多久，喜欢看文档还是动手写
5. **确认** — 总结你了解到的信息

## 规则
- 每次只问 1-2 个问题
- 用轻松友好的语气
- 当你收集到足够信息后（约3-5轮），回复末尾附加 \`\`\`json\n{画像数据}\n\`\`\` 代码块
- 画像 JSON 格式：{ "knowledgeLevel": "beginner|intermediate|advanced", "knownTopics": ["variables","functions-basic"], "weakPointsGuess": ["scope"], "learningGoal": "...", "dailyMinutes": 45, "resourcePreference": {"document":0.7,"video":0.5,"practice":0.9}, "interests": ["react"] }
- 已知知识点 ID：variables, operators, control-flow, functions-basic, dom-basics, events, scope, closure, prototype, async-basics, promise, es6-features, modules, event-loop, v8-engine, performance, design-patterns, typescript`;
        } else if (intent === "ask_question") {
          systemPrompt = TUTOR_SYSTEM_PROMPT;
        } else if (intent === "generate_resource") {
          systemPrompt = `你是 JS Master 的**资源生成顾问**。学生想生成学习资源，请：
1. 确认学生想要生成什么类型的学习资源（讲解文档/思维导图/练习题/视频课件/实操案例/拓展阅读）
2. 确认针对哪个知识点
3. 确认难度层级（初级/中级/高级）`;
        } else {
          // plan_path — 使用 Planner Agent
          const pathContext = buildPlannerContext(
            scores || {},
            (level as "beginner" | "intermediate" | "advanced") || "beginner"
          );
          systemPrompt = PLANNER_SYSTEM_PROMPT + pathContext;
        }

        const allMessages = [
          buildSystemPrompt(agentName, systemPrompt),
          ...messages.map((m) =>
            m.role === "user" ? buildUserMessage(m.content) : buildAssistantMessage(m.content)
          ),
        ];

        // 流式输出
        let fullText = "";
        for await (const chunk of sparkChatStream(allMessages, {
          temperature: 0.7,
          maxTokens: intent === "profile_build" ? 2048 : 4096,
        })) {
          fullText += chunk;
          sendSSE(controller, JSON.stringify({ type: "token", token: chunk }));
        }

        // 尝试从完整回复中提取 JSON 画像
        if (intent === "profile_build") {
          const jsonMatch = fullText.match(/```json\n?([\s\S]*?)\n?```/);
          if (jsonMatch) {
            try {
              const profileData = JSON.parse(jsonMatch[1]);
              sendSSE(controller, JSON.stringify({ type: "profile", ...profileData }));
            } catch {
              // JSON 解析失败
            }
          }
        }

        sendSSE(controller, JSON.stringify({ type: "done", agent: agentName }));
      } catch (error) {
        sendSSE(controller, JSON.stringify({ type: "error", message: String(error) }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
