/**
 * POST /api/student/knowledge/verify
 * "我已掌握"验证对话 — SSE 流式 3-5 个快速问题
 */

import { NextRequest } from "next/server";
import {
  sparkChatStream,
  buildSystemPrompt,
  buildUserMessage,
  buildAssistantMessage,
} from "@/server/llm/spark";
import { getNodeContent } from "@/server/knowledge/content";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { prisma } from "@/server/db/prisma";
import { sendSSE, SSE_HEADERS } from "@/lib/api";

const VERIFIER_SYSTEM_PROMPT = `你是一个 JavaScript 知识掌握度验证专家。学生声称已经掌握了某个知识点，你需要通过 3-5 个快速问题进行验证。

**流程：**
1. 开场说明验证流程（简短1句话）
2. 逐一提问（从易到难，覆盖概念+代码+误区）
3. 每次提问后等待学生回答
4. 所有问题问完后，输出最终验证结果

**最终输出格式**（在对话最后以 JSON 形式输出）：
\`\`\`json
{
  "passed": true/false,
  "score": 0-100,
  "feedback": "验证评语"
}
\`\`\`

**判定标准：**
- 3 题正确 → passed=true, score≥80
- 2 题正确 → passed=true, score≥60
- 1 题正确 → passed=false, score≥30
- 0 题正确 → passed=false, score<30

**知识点内容参考：**
{nodeContent}

请开始验证。`;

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
  const { messages, nodeId, userId = "student-demo" } = body as {
    messages?: Array<{ role: string; content: string }>;
    nodeId?: string;
    userId?: string;
  };

  if (!nodeId || !messages || !Array.isArray(messages)) {
    return new Response(JSON.stringify({ error: "缺少 nodeId" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const content = getNodeContent(nodeId);
  const graph = loadKnowledgeGraph();
  const node = graph.nodes.find((n) => n.id === nodeId);

  const contentText = content
    ? `知识点：${node?.name ?? nodeId}\n说明：${content.explanation}\n代码示例：${content.codeExample}`
    : `知识点：${node?.name ?? nodeId}`;

  const systemPrompt = VERIFIER_SYSTEM_PROMPT.replace(
    "{nodeContent}",
    contentText
  );

  const fullMessages = [
    buildSystemPrompt("掌握度验证专家", systemPrompt),
    ...messages.map((m: { role: string; content: string }) =>
      m.role === "user"
        ? buildUserMessage(m.content)
        : buildAssistantMessage(m.content)
    ),
  ];

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(controller, JSON.stringify({ type: "start", nodeId }));

        let fullText = "";

        for await (const chunk of sparkChatStream(fullMessages, {
          temperature: 0.5,
          maxTokens: 2048,
        })) {
          fullText += chunk;
          sendSSE(
            controller,
            JSON.stringify({ type: "token", token: chunk })
          );
        }

        // 尝试从回复中提取验证结果 JSON
        const jsonMatch = fullText.match(
          /```json\n?([\s\S]*?)\n?```/
        );
        let verdict: {
          passed: boolean;
          score: number;
          feedback: string;
        } | null = null;

        if (jsonMatch) {
          try {
            verdict = JSON.parse(jsonMatch[1]);
          } catch {
            // 解析失败，默认为未通过
          }
        }

        // 如果验证通过，更新知识掌握度
        if (verdict?.passed) {
          const profile = await prisma.studentProfile.findUnique({
            where: { userId },
            select: { knowledgeScores: true },
          });

          const scores =
            (profile?.knowledgeScores as Record<string, number | null>) || {};
          scores[nodeId] = verdict.score;

          // upsert: profile 可能还不存在（首次使用）
          await prisma.studentProfile.upsert({
            where: { userId },
            create: { userId, knowledgeScores: scores as any },
            update: { knowledgeScores: scores as any },
          });
        }

        sendSSE(
          controller,
          JSON.stringify({
            type: "verdict",
            nodeId,
            verdict: verdict || { passed: false, score: 0, feedback: "无法解析验证结果" },
          })
        );

        sendSSE(controller, JSON.stringify({ type: "done" }));
      } catch (error) {
        console.error("[student/knowledge/verify]", error);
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
