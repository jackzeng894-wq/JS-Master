/**
 * POST /api/student/course/judge
 *
 * AI 评判编码挑战 — 将学生代码+运行输出发送给 LLM，
 * 由 LLM 根据挑战要求判断代码是否正确。
 */
import { NextRequest } from "next/server";
import { getLlmClient } from "@/server/llm/client";
import { parseJsonFromReply } from "@/server/agents/utils";
import { logger } from "@/server/logger";

const MODULE = "course-judge";

interface JudgeRequest {
  code: string;
  challenge: {
    id: string;
    title: string;
    description: string;
    judgeType: "ai";
    hint?: string;
  };
  nodeName: string;
}

interface JudgeResult {
  passed: boolean;
  score: number;       // 0-100
  feedback: string;    // 中文评语
}

export async function POST(req: NextRequest) {
  // ---- 解析请求体 ----
  let body: JudgeRequest;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "请求体格式错误" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { code, challenge, nodeName } = body || {};
  if (!code || !challenge?.title) {
    return new Response(JSON.stringify({ error: "缺少必要字段 code/challenge" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // ---- 构建 AI 评判 prompt ----
  const systemPrompt = `你是一个严格的 JavaScript 编程评审专家。你的任务是根据题目要求评估学生代码是否通过。

评分标准：
1. 代码能否正确实现题目要求的功能（占 70 分）
2. 代码是否使用了题目指定的知识点/技巧（占 15 分）
3. 代码是否简洁清晰、无冗余（占 15 分）

返回严格 JSON 格式（不要markdown包裹）：
{"passed": true/false, "score": 0-100, "feedback": "中文评语"}

注意：
- passed 必须基于 score >= 60（及格线）
- feedback 要具体：指出正确之处和需要改进的地方
- 如果学生写了完全无关的代码，score 给 0，passed 为 false
- 如果代码有严重错误（语法错误、运行时错误），score 为 0，passed 为 false`;

  const userPrompt = `【知识点】${nodeName}

【题目】${challenge.title}

【题目描述】
${challenge.description}

${challenge.hint ? `【提示】${challenge.hint}\n` : ""}
【学生代码】
\`\`\`javascript
${code}
\`\`\`

请根据题目要求评审上述代码，返回 JSON 格式的评判结果。`;

  // ---- 调用 LLM ----
  try {
    const llmClient = getLlmClient();
    const reply = await llmClient.chat([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ], { temperature: 0.3, maxTokens: 4000 });

    // ---- 解析结果 ----
    const result = parseJsonFromReply<JudgeResult>(reply, {
      passed: false,
      score: 0,
      feedback: "AI 评判服务暂时不可用，请稍后重试",
    });

    logger.info(MODULE, "judge complete", {
      challengeId: challenge.id,
      passed: result.passed,
      score: result.score,
    });

    return new Response(JSON.stringify(result), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    logger.error(MODULE, "judge failed", { error: String(err) });
    return new Response(
      JSON.stringify({
        passed: false,
        score: 0,
        feedback: "AI 评判服务异常，请稍后重试",
      }),
      {
        status: 200, // 不报 HTTP 错误，让学生能看到降级提示
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
