/**
 * GET /api/student/projects
 * 学生项目历史列表
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "student-demo";

    const sessions = await prisma.projectSession.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      take: 20,
    });

    const graph = loadKnowledgeGraph();

    const enriched = sessions.map((s) => {
      const node = graph.nodes.find((n) => n.id === s.nodeId);
      return {
        id: s.id,
        nodeId: s.nodeId,
        nodeName: node?.name ?? s.nodeId,
        status: s.status,
        hasAiReview: !!s.aiInitialReview,
        hasTeacherReview: !!s.teacherReview,
        hasFeedback: !!s.finalFeedback,
        aiScores: s.aiInitialReview
          ? {
              innovation: (s.aiInitialReview as any)?.innovation,
              practicality: (s.aiInitialReview as any)?.practicality,
              completeness: (s.aiInitialReview as any)?.completeness,
              difficulty: (s.aiInitialReview as any)?.difficulty,
            }
          : null,
        teacherScores: s.teacherReview
          ? {
              innovation: (s.teacherReview as any)?.innovation,
              practicality: (s.teacherReview as any)?.practicality,
              completeness: (s.teacherReview as any)?.completeness,
              difficulty: (s.teacherReview as any)?.difficulty,
            }
          : null,
        startedAt: s.startedAt,
        submittedAt: s.submittedAt,
      };
    });

    return NextResponse.json({ projects: enriched });
  } catch (error) {
    console.error("[student/projects]", error);
    return NextResponse.json(
      { error: "获取项目列表失败" },
      { status: 500 }
    );
  }
}
