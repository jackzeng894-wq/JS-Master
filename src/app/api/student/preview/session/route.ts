/**
 * GET /api/student/preview/session
 * 获取学生当前/历史预习会话
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "student-demo";
    const status = searchParams.get("status"); // optional filter

    const where: Record<string, unknown> = { userId };
    if (status) where.status = status;

    const sessions = await prisma.previewSession.findMany({
      where,
      orderBy: { startedAt: "desc" },
      take: 20,
    });

    // 附带节点名称
    const { loadKnowledgeGraph } = await import("@/server/knowledge/graph");
    const graph = loadKnowledgeGraph();

    const enriched = sessions.map((s) => {
      const node = graph.nodes.find((n) => n.id === s.nodeId);
      return {
        ...s,
        nodeName: node?.name ?? s.nodeId,
        nodeLevel: node?.level ?? "beginner",
      };
    });

    return NextResponse.json({ sessions: enriched });
  } catch (error) {
    console.error("[student/preview/session]", error);
    return NextResponse.json(
      { error: "获取预习会话失败" },
      { status: 500 }
    );
  }
}
