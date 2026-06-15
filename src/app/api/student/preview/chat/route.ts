/**
 * POST /api/student/preview/chat
 * 预习苏格拉底式引导对话 — SSE 流式推送
 * 基于 Tutor system prompt 变体，引导而非直接给答案
 */

import { NextRequest } from "next/server";
import {
  sparkChatStream,
  buildSystemPrompt,
  buildUserMessage,
  buildAssistantMessage,
} from "@/server/llm/spark";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { getNodeContent } from "@/server/knowledge/content";
import { sendSSE, SSE_HEADERS } from "@/lib/api";

const SOCRATIC_SYSTEM_PROMPT = `你是一个苏格拉底式 JavaScript 教学导师，你的任务是通过引导式对话帮助学生预习知识点。

**核心原则：**
1. **不直接给答案** — 用反问和提示引导学生自己发现
2. **循序渐进** — 从简单问题开始，逐步深入
3. **关联已知** — 将新概念和学生已有的知识联系起来
4. **积极反馈** — 学生答对时给予肯定，答错时给温和的纠正提示
5. **总结巩固** — 在合适的时候帮学生总结当前收获

**对话风格：**
- 用中文交流，代码术语保留英文
- 每次只问一个问题，等学生回答后再继续
- 学生卡住时，给一个小提示，不要给完整答案
- 适当使用类比帮助学生理解抽象概念

**教学内容：**
- 根据下方提供的知识点内容进行教学
- 覆盖概念理解、代码实践、常见误区三个维度
- 至少提问 3 个核心问题检验学生理解

{nodeContent}

请开始引导预习对话，先简短介绍今天要预习的内容，然后提出第一个引导性问题。`;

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
  const { messages, nodeId } = body as {
    messages?: Array<{ role: string; content: string }>;
    nodeId?: string;
  };

  if (!nodeId || !messages || !Array.isArray(messages)) {
    return new Response(JSON.stringify({ error: "缺少 nodeId 或 messages" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 加载知识点内容注入 system prompt
  const content = getNodeContent(nodeId);
  const graph = loadKnowledgeGraph();
  const node = graph.nodes.find((n) => n.id === nodeId);

  const contentText = content
    ? `**当前预习知识点**：${node?.name ?? nodeId}\n**知识点说明**：${content.explanation}\n**代码示例**：\n\`\`\`javascript\n${content.codeExample}\n\`\`\``
    : `**当前预习知识点**：${node?.name ?? nodeId}`;

  const systemPrompt = SOCRATIC_SYSTEM_PROMPT.replace(
    "{nodeContent}",
    contentText
  );

  const fullMessages = [
    buildSystemPrompt("苏格拉底式教学导师", systemPrompt),
    ...messages.map((m) =>
      m.role === "user"
        ? buildUserMessage(m.content)
        : buildAssistantMessage(m.content)
    ),
  ];

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(
          controller,
          JSON.stringify({ type: "start", nodeId })
        );

        let fullText = "";

        for await (const chunk of sparkChatStream(fullMessages, {
          temperature: 0.7,
          maxTokens: 2048,
        })) {
          fullText += chunk;
          sendSSE(
            controller,
            JSON.stringify({ type: "token", token: chunk })
          );
        }

        sendSSE(
          controller,
          JSON.stringify({ type: "done", fullText })
        );
      } catch (error) {
        console.error("[student/preview/chat]", error);
        sendSSE(
          controller,
          JSON.stringify({
            type: "error",
            message: String(error),
          })
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
