/**
 * GET /api/student/project/[id]
 * 获取项目详情（指导书 + 提交 + 标注 + 评价）
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await prisma.projectSession.findUnique({
      where: { id: params.id },
    });

    if (!session) {
      return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    }

    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === session.nodeId);

    // 如果有 previewSessionId，获取预习分析
    let previewAnalysis = null;
    if (session.previewSessionId) {
      const ps = await prisma.previewSession.findUnique({
        where: { id: session.previewSessionId },
        select: { aiAnalysis: true },
      });
      previewAnalysis = ps?.aiAnalysis ?? null;
    }

    return NextResponse.json({
      session: {
        id: session.id,
        userId: session.userId,
        nodeId: session.nodeId,
        previewSessionId: session.previewSessionId,
        status: session.status,
        guideContent: session.guideContent,
        codeSubmission: session.codeSubmission,
        markedLines: session.markedLines,
        reportContent: session.reportContent,
        aiInitialReview: session.aiInitialReview,
        teacherReview: session.teacherReview,
        finalFeedback: session.finalFeedback,
        startedAt: session.startedAt,
        submittedAt: session.submittedAt,
      },
      node: node
        ? { id: node.id, name: node.name, level: node.level, category: node.category }
        : null,
      previewAnalysis,
    });
  } catch (error) {
    console.error("[student/project/[id]]", error);
    return NextResponse.json(
      { error: "获取项目详情失败" },
      { status: 500 }
    );
  }
}
