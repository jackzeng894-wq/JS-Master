/**
 * POST /api/student/assistant/code
 * 代码助手：Debug / 优化 / 解释 — SSE 流式返回
 */

import { NextRequest } from "next/server";
import { sparkChatStream, buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";
import { sendSSE, SSE_HEADERS } from "@/lib/api";

const ASSISTANT_PROMPTS: Record<string, string> = {
  debug: "你是 JavaScript 调试专家。分析代码中的 bug，给出修复建议。",
  optimize: "你是 JavaScript 性能优化专家。分析代码中的性能问题，给出优化方案。",
  explain: "你是 JavaScript 教学专家。用通俗的中文解释代码的运行逻辑和关键概念。",
};

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "请求体格式错误，需要有效 JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const { code, action = "explain" } = body as { code?: string; action?: string };

  if (!code) {
    return new Response(JSON.stringify({ error: "缺少代码" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const systemPrompt = ASSISTANT_PROMPTS[action] || ASSISTANT_PROMPTS.explain;

  const messages = [
    buildSystemPrompt("代码助手", systemPrompt),
    buildUserMessage(
      `请分析以下代码：\n\`\`\`javascript\n${code}\n\`\`\`\n\n请直接给出分析结果，使用中文。`
    ),
  ];

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(controller, JSON.stringify({ type: "start", action }));

        let fullText = "";
        for await (const chunk of sparkChatStream(messages, {
          temperature: 0.5,
          maxTokens: 2048,
        })) {
          fullText += chunk;
          sendSSE(
            controller,
            JSON.stringify({ type: "token", token: chunk })
          );
        }

        sendSSE(controller, JSON.stringify({ type: "done", fullText }));
      } catch (error) {
        console.error("[assistant/code]", error);
        sendSSE(
          controller,
          JSON.stringify({ type: "error", message: String(error) })
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
