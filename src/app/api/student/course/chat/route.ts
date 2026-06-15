/**
 * POST /api/student/course/chat
 *
 * 课程专属 AI 助教 — 锁定知识点上下文，支持两种模式：
 * - "tutor"：答疑助教，结合 ChromaDB RAG 知识库解答学生问题
 * - "verify"：掌握验证，苏格拉底式问答评估学生是否真正理解
 */
import { NextRequest } from "next/server";
import { sparkChatStream, buildSystemPrompt, buildUserMessage, buildAssistantMessage } from "@/server/llm/spark";
import { sendSSE, SSE_HEADERS } from "@/lib/api";
import { retrieveRelevantContext } from "@/server/rag/retriever";
import { logger } from "@/server/logger";

// ============================================================
// System Prompt 构建
// ============================================================

function buildTutorPrompt(nodeName: string, knowledgeContext: string): string {
  return `你是 JS Master 课程中的 **AI 助教**，当前学生正在学习「${nodeName}」。

## 你的身份
- 友好的 JavaScript 学习助教
- 精通 JavaScript 的所有知识点
- 善于用简单易懂的方式解释复杂概念

## 课程知识参考
${knowledgeContext ? `以下是从知识库中检索到的相关参考内容：\n${knowledgeContext}` : "（暂无额外参考内容）"}

## 对话规则
1. **聚焦当前知识点** — 回答紧扣「${nodeName}」，不要偏离到无关话题
2. **举例驱动** — 每次解释都附带简短代码示例
3. **循序渐进** — 如果学生表示不懂，从更基础的角度重新解释
4. **鼓励动手** — 建议学生在右侧代码沙箱中亲手运行示例代码
5. **简短扼要** — 每次回复控制在 3-5 句，避免长篇大论
6. **用中文回复**
7. **不要虚构不存在的内容** — 如果学生的提问超出知识库覆盖范围，诚实地说明并建议切换到通用对话`;
}

function buildVerifyPrompt(nodeName: string): string {
  return `你是 JS Master 的 **知识掌握验证官**。学生声称已经掌握了「${nodeName}」，你需要通过苏格拉底式问答来验证。

## 验证流程
1. **第一问：概念理解** — 问一个关于${nodeName}核心概念的问题（如"请用自己的话解释什么是……"）
2. **第二问：应用场景** — 给一个实际场景，要求学生说出如何用${nodeName}解决问题
3. **第三问：代码实战**（可选）— 如果前两问有疑虑，让学生写一段伪代码或分析一段代码

## 评分标准
- **80-100 分**：概念准确，能举出合适的应用场景，代码正确 — **通过**
- **50-79 分**：基本理解但有模糊/错误，应用场景不完全恰当 — **不通过，还需复习**
- **0-49 分**：概念错误，无法说出正确应用 — **不通过，建议重新学习**

## 对话规则
1. 一次只问一个问题，根据学生回答决定下一问的深度和方向
2. 语气友好，像导师在面试学生，不是考试官
3. 如果学生答不上来，可以给提示，但提示后评分降低
4. 完成 2-3 个问题后，输出评分结果

## 输出评分结果格式
当你认为已收集足够信息时，在回复末尾附加：
\`\`\`json
{ "passed": true/false, "score": 0-100, "feedback": "简短评语：学生哪些理解得好，哪里还需加强" }
\`\`\`

请开始第一个验证问题。用中文，语气温和鼓励。`;
}

// ============================================================
// POST Handler
// ============================================================

export async function POST(req: NextRequest) {
  // 1. 解析请求体
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response('{"error":"请求体格式错误，需要有效 JSON"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { nodeId, nodeName, mode, history } = body as {
    nodeId?: string;
    nodeName?: string;
    mode?: "tutor" | "verify";
    history?: { role: string; content: string }[];
  };

  const topic = nodeName || nodeId || "当前知识点";
  const chatMode = mode || "tutor";

  // 3. 构建 System Prompt
  let knowledgeContext = "";
  if (chatMode === "tutor" && nodeId) {
    try {
      const retrieved = await retrieveRelevantContext(nodeId, 3);
      if (retrieved && typeof retrieved === "string") {
        knowledgeContext = retrieved;
      }
    } catch {
      // RAG 不可用时静默降级
    }
  }

  const systemPrompt =
    chatMode === "verify"
      ? buildVerifyPrompt(topic)
      : buildTutorPrompt(topic, knowledgeContext);

  const agentName = chatMode === "verify" ? "VerifyAgent" : "CourseTutor";

  // 4. 构建消息
  const allMessages = [
    buildSystemPrompt(agentName, systemPrompt),
    ...(history || []).map((m) =>
      m.role === "user" || m.role === "assistant"
        ? m.role === "user"
          ? buildUserMessage(m.content)
          : buildAssistantMessage(m.content)
        : buildUserMessage(m.content)
    ),
  ];

  // 5. SSE 流式响应
  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(controller, JSON.stringify({ type: "agent", agent: agentName, mode: chatMode }));

        let fullText = "";
        for await (const chunk of sparkChatStream(allMessages, {
          temperature: 0.7,
          maxTokens: chatMode === "verify" ? 2048 : 4096,
        })) {
          fullText += chunk;
          sendSSE(controller, JSON.stringify({ type: "token", token: chunk }));
        }

        // 验证模式：尝试提取评分 JSON
        if (chatMode === "verify") {
          const jsonMatch = fullText.match(/```json\s*\n?([\s\S]*?)\n?```/);
          if (jsonMatch) {
            try {
              const result = JSON.parse(jsonMatch[1]);
              sendSSE(controller, JSON.stringify({
                type: "verify_result",
                passed: result.passed ?? false,
                score: result.score ?? 0,
                feedback: result.feedback ?? "",
              }));
            } catch {
              logger.warn("course-chat", "无法解析验证结果 JSON", { text: jsonMatch[1].slice(0, 100) });
            }
          }
        }

        sendSSE(controller, JSON.stringify({ type: "done", agent: agentName }));
      } catch (error) {
        logger.error("course-chat", "SSE 流错误", { error: String(error) });
        sendSSE(controller, JSON.stringify({ type: "error", message: String(error) }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
