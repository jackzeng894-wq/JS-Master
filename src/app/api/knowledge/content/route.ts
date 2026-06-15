/**
 * GET /api/knowledge/content?nodeId=xxx
 * 获取知识点静态内容（图解 + 文字 + 代码示例）
 */

import { NextRequest, NextResponse } from "next/server";
import { getNodeContent } from "@/server/knowledge/content";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { logger } from "@/server/logger";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get("nodeId");

    if (!nodeId) {
      return NextResponse.json(
        { error: "缺少 nodeId 参数" },
        { status: 400 }
      );
    }

    const content = getNodeContent(nodeId);
    if (!content) {
      return NextResponse.json(
        { error: `知识点 "${nodeId}" 的静态内容不存在` },
        { status: 404 }
      );
    }

    // 附带知识点的基本信息
    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === nodeId);

    return NextResponse.json(
      {
        nodeId,
        nodeName: node?.name ?? nodeId,
        level: node?.level ?? "beginner",
        category: node?.category ?? "",
        ...content,
      },
      {
        // 🆕 静态内容缓存 1 小时（内容来自本地 JSON，不常变）
        headers: { "Cache-Control": "public, max-age=3600" },
      },
    );
  } catch (error) {
    logger.error("KnowledgeContent", "获取知识点内容失败", { error: String(error) });
    return NextResponse.json(
      { error: "获取知识点内容失败" },
      { status: 500 }
    );
  }
}
