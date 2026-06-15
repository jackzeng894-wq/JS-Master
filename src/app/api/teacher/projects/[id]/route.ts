/**
 * GET/PUT /api/teacher/projects/[id]
 * 查看项目详情 / 教师 4 维评分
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

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true },
    });

    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === session.nodeId);

    // 如果有预览会话，获取预习数据
    let previewData = null;
    if (session.previewSessionId) {
      const ps = await prisma.previewSession.findUnique({
        where: { id: session.previewSessionId },
        select: { aiAnalysis: true, teacherOverride: true },
      });
      previewData = ps;
    }

    return NextResponse.json({
      session: {
        id: session.id,
        userId: session.userId,
        nodeId: session.nodeId,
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
      student: user,
      node: node
        ? { id: node.id, name: node.name, level: node.level, category: node.category }
        : null,
      previewData,
    });
  } catch (error) {
    console.error("[teacher/projects/[id]]", error);
    return NextResponse.json(
      { error: "获取项目详情失败" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const { innovation, practicality, completeness, difficulty, note } = body as {
      innovation?: number;
      practicality?: number;
      completeness?: number;
      difficulty?: number;
      note?: string;
    };

    const session = await prisma.projectSession.findUnique({
      where: { id: params.id },
    });

    if (!session) {
      return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    }

    const teacherReview = {
      innovation: innovation ?? 0,
      practicality: practicality ?? 0,
      completeness: completeness ?? 0,
      difficulty: difficulty ?? 0,
      note: note || "",
      reviewedAt: new Date().toISOString(),
    };

    await prisma.projectSession.update({
      where: { id: params.id },
      data: {
        teacherReview: teacherReview as any,
        status: "reviewed",
      },
    });

    return NextResponse.json({ success: true, teacherReview });
  } catch (error) {
    console.error("[teacher/projects/[id]]", error);
    return NextResponse.json(
      { error: "保存评分失败" },
      { status: 500 }
    );
  }
}
