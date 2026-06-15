/**
 * POST /api/agent/generate
 *
 * 资源生成 API — 并行调用 6 子 Agent，SSE 流式推送每个资源的完成状态
 */

import { NextRequest } from "next/server";
import {
  generateOneResource,
  type ResourceType,
} from "@/server/agents/gen-orchestrator";
import { generateWithGuardian } from "@/server/agents/guardian";
import { sendSSE } from "@/lib/api";
import { retrieveRelevantContext } from "@/server/rag/retriever";
import { logger } from "@/server/logger";

// 🆕 请求去重：防止快速重复提交（如双击按钮）
const dedupCache = new Map<string, number>();
const DEDUP_TTL_MS = 10_000; // 10 秒内相同请求视为重复
// 定期清理过期条目
setInterval(() => {
  const now = Date.now();
  const expired: string[] = [];
  dedupCache.forEach((ts, key) => {
    if (now - ts > DEDUP_TTL_MS) expired.push(key);
  });
  expired.forEach((key) => dedupCache.delete(key));
}, 30_000).unref();

const RESOURCE_TYPES: ResourceType[] = [
  "lecture",
  "mindmap",
  "quiz",
  "video-script",
  "practice",
  "extended",
];

const RESOURCE_LABELS: Record<ResourceType, string> = {
  lecture: "讲解文档",
  mindmap: "思维导图",
  quiz: "练习题",
  "video-script": "视频课件",
  practice: "实操案例",
  extended: "拓展阅读",
};

export async function POST(req: NextRequest) {
  // 🛡️ 安全解析请求体
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "请求体格式错误，需要有效 JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const {
    nodeId,
    nodeName,
    level = "intermediate",
    weakPoints,
    enableGuardian = true,
  } = body as {
    nodeId?: string;
    nodeName?: string;
    level?: string;
    weakPoints?: string[];
    enableGuardian?: boolean;
  };

  if (!nodeId || !nodeName) {
    return new Response(JSON.stringify({ error: "缺少 nodeId 或 nodeName" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 🆕 请求去重：相同 nodeId + level 在 10 秒内视为重复请求
  const dedupKey = `${nodeId}:${level}`;
  const lastRequest = dedupCache.get(dedupKey);
  if (lastRequest && Date.now() - lastRequest < DEDUP_TTL_MS) {
    logger.warn("GenerateAPI", "检测到重复请求，已拒绝", { nodeId, level });
    return new Response(
      JSON.stringify({ error: "请勿重复提交，正在生成中..." }),
      { status: 429, headers: { "Content-Type": "application/json" } },
    );
  }
  dedupCache.set(dedupKey, Date.now());

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // 告知前端开始生成
        sendSSE(
          controller,
          JSON.stringify({
            type: "start",
            nodeId,
            nodeName,
            totalTypes: RESOURCE_TYPES.length,
            types: RESOURCE_TYPES.map((t) => ({
              type: t,
              label: RESOURCE_LABELS[t],
            })),
          })
        );

        // RAG 知识库检索（非阻塞，ChromaDB 不可用时降级）
        let ragContext = "";
        try {
          ragContext = await retrieveRelevantContext(
            `${nodeName} ${level} JavaScript 知识点`
          );
          if (ragContext) {
            sendSSE(
              controller,
              JSON.stringify({ type: "rag_ready" })
            );
          }
        } catch (e) {
          logger.warn("GenerateAPI", "RAG 检索失败，降级运行", { error: String(e) });
        }

        // 并行生成 6 种资源 — 体现多智能体协同
        const generateTask = async (type: ResourceType) => {
          sendSSE(
            controller,
            JSON.stringify({
              type: "progress",
              resourceType: type,
              label: RESOURCE_LABELS[type],
            })
          );

          const generateWithRag = (
            t: ResourceType,
            nn: string,
            lv: string,
            wp?: string[],
            cc?: string
          ) => generateOneResource(t, nn, lv, wp, cc, ragContext);

          const { result, rounds, guardianResult } = await generateWithGuardian(
            generateWithRag,
            nodeName,
            level,
            type,
            weakPoints,
            { enableCorrection: enableGuardian, maxRounds: 3 }
          );

          if (rounds > 1) {
            sendSSE(
              controller,
              JSON.stringify({
                type: "correction_round",
                resourceType: type,
                label: RESOURCE_LABELS[type],
                rounds,
                maxRounds: 3,
              })
            );
          }

          if (enableGuardian && !result.error) {
            sendSSE(
              controller,
              JSON.stringify({
                type: "guardian_check",
                resourceType: type,
                label: RESOURCE_LABELS[type],
                pass: guardianResult.pass,
                factualScore: guardianResult.factualScore,
                safetyScore: guardianResult.safetyScore,
                factualIssues: guardianResult.factualIssues,
                safetyIssues: guardianResult.safetyIssues,
                rounds,
              })
            );
          }

          if (result.error) {
            sendSSE(
              controller,
              JSON.stringify({
                type: "error_item",
                resourceType: type,
                label: RESOURCE_LABELS[type],
                error: result.error,
              })
            );
          } else {
            sendSSE(
              controller,
              JSON.stringify({
                type: "item_complete",
                resourceType: type,
                label: RESOURCE_LABELS[type],
                content: result.content,
              })
            );
          }

          return result;
        };

        // 并行执行所有 6 个资源生成任务
        const results = (await Promise.allSettled(
          RESOURCE_TYPES.map((type) => generateTask(type))
        )).map((r) =>
          r.status === "fulfilled" ? r.value : { type: "unknown" as ResourceType, label: "", content: {}, error: r.reason?.message || "任务失败" }
        );

        // 全部完成
        sendSSE(
          controller,
          JSON.stringify({
            type: "complete",
            nodeId,
            totalGenerated: results.filter((r) => !r.error).length,
            totalError: results.filter((r) => r.error).length,
          })
        );
      } catch (error) {
        sendSSE(
          controller,
          JSON.stringify({
            type: "error",
            message: error instanceof Error ? error.message : "未知错误",
          })
        );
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
