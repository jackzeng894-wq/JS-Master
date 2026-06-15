/**
 * POST /api/admin/rag/reindex
 *
 * 管理端点：重建 RAG 向量索引（需要管理员权限）
 */

import { NextRequest, NextResponse } from "next/server";
import { chunkAllNodes, chunkSingleNode } from "@/server/rag/chunker";
import { initCollection, indexAll, indexSingleNode } from "@/server/rag/vector-store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { nodeId } = body as { nodeId?: string };

    if (nodeId) {
      // 单节点增量重索引
      const chunks = chunkSingleNode(nodeId);
      const count = await indexSingleNode(chunks);
      return NextResponse.json({
        success: true,
        indexed: count,
        nodeId,
      });
    }

    // 全量重索引
    await initCollection();
    const chunks = chunkAllNodes();
    const count = await indexAll(chunks);
    return NextResponse.json({
      success: true,
      indexed: count,
      totalNodes: (() => { const ids: string[] = []; for (const c of chunks) { if (ids.indexOf(c.nodeId) === -1) ids.push(c.nodeId); } return ids.length; })(),
    });
  } catch (error) {
    console.error("[RAG reindex] 失败:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "索引重建失败",
      },
      { status: 500 }
    );
  }
}
