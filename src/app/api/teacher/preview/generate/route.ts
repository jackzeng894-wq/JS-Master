/**
 * POST /api/teacher/preview/generate
 * 教师分层资源生成 — SSE 流式推送 3 层 × 6 种资源生成进度
 * 共享：思维导图(1份) + 分层：讲义/题库/视频/实操/拓展(3×5=15份) = 16份
 */

import { NextRequest } from "next/server";
import {
  generateOneResource,
  type ResourceType,
} from "@/server/agents/gen-orchestrator";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { sendSSE, SSE_HEADERS } from "@/lib/api";

const TIER_CONFIG = [
  { key: "basic", label: "基础层", level: "beginner" as const },
  { key: "standard", label: "标准层", level: "intermediate" as const },
  { key: "challenge", label: "挑战层", level: "advanced" as const },
];

const TIERED_TYPES: ResourceType[] = [
  "lecture",
  "quiz",
  "video-script",
  "practice",
  "extended",
];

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
  const { nodeId } = body as { nodeId?: string };

  if (!nodeId) {
    return new Response(JSON.stringify({ error: "缺少 nodeId" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const graph = loadKnowledgeGraph();
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (!node) {
    return new Response(JSON.stringify({ error: "知识点不存在" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(
          controller,
          JSON.stringify({
            type: "start",
            nodeId,
            nodeName: node.name,
            tierCount: 3,
            totalItems: 16,
          })
        );

        // 1. 共享思维导图（只需生成一次）
        sendSSE(
          controller,
          JSON.stringify({
            type: "progress",
            tier: "shared",
            label: "思维导图",
            index: 1,
            total: 16,
          })
        );

        const mindmapResult = await generateOneResource(
          "mindmap",
          node.name,
          "intermediate"
        );

        if (mindmapResult.error) {
          sendSSE(
            controller,
            JSON.stringify({
              type: "error_item",
              tier: "shared",
              resourceType: "mindmap",
              label: "思维导图",
              error: mindmapResult.error,
            })
          );
        } else {
          sendSSE(
            controller,
            JSON.stringify({
              type: "item_complete",
              tier: "shared",
              resourceType: "mindmap",
              label: "思维导图",
              content: mindmapResult.content,
            })
          );
        }

        let completedCount = 1;

        // 2. 逐层生成 5 种分层资源
        for (const tier of TIER_CONFIG) {
          sendSSE(
            controller,
            JSON.stringify({
              type: "tier_start",
              tier: tier.key,
              label: tier.label,
            })
          );

          // 层内并行生成
          const results = await Promise.all(
            TIERED_TYPES.map((type) =>
              generateOneResource(type, node.name, tier.level)
            )
          );

          for (const result of results) {
            completedCount++;
            if (result.error) {
              sendSSE(
                controller,
                JSON.stringify({
                  type: "error_item",
                  tier: tier.key,
                  resourceType: result.type,
                  label: result.label,
                  error: result.error,
                })
              );
            } else {
              sendSSE(
                controller,
                JSON.stringify({
                  type: "item_complete",
                  tier: tier.key,
                  resourceType: result.type,
                  label: result.label,
                  content: result.content,
                })
              );
            }

            // 心跳：每 5 项发送一次保持连接
            if (completedCount % 5 === 0) {
              sendSSE(controller, ": heartbeat");
            }
          }

          sendSSE(
            controller,
            JSON.stringify({
              type: "tier_complete",
              tier: tier.key,
              completedCount,
              total: 16,
            })
          );
        }

        sendSSE(
          controller,
          JSON.stringify({
            type: "done",
            nodeId,
            totalGenerated: completedCount,
          })
        );
      } catch (error) {
        console.error("[teacher/preview/generate]", error);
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
