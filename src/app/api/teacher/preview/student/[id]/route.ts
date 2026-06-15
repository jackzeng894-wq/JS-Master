/**
 * GET /api/teacher/preview/student/[id]
 * PUT /api/teacher/preview/student/[id]
 * 单学生预习详情（原始数据 + AI 分析）和教师覆盖
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params; // 这里是 previewSessionId

    const session = await prisma.previewSession.findUnique({
      where: { id },
    });

    if (!session) {
      return NextResponse.json(
        { error: "预习会话不存在" },
        { status: 404 }
      );
    }

    // 获取学生信息
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, email: true },
    });

    // 获取节点信息
    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === session.nodeId);

    // 原始数据
    const rawData = {
      chatMessages: session.chatMessages,
      quizAnswers: session.quizAnswers,
      summary: session.summary,
    };

    // AI 分析
    const aiAnalysis = session.aiAnalysis;

    // 教师覆盖
    const teacherOverride = session.teacherOverride;

    return NextResponse.json({
      session: {
        id: session.id,
        userId: session.userId,
        nodeId: session.nodeId,
        tier: session.tier,
        status: session.status,
        startedAt: session.startedAt,
        completedAt: session.completedAt,
      },
      student: user,
      node: node
        ? { id: node.id, name: node.name, level: node.level, category: node.category }
        : null,
      rawData,
      aiAnalysis,
      teacherOverride,
    });
  } catch (error) {
    console.error("[teacher/preview/student]", error);
    return NextResponse.json(
      { error: "获取学生预习详情失败" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await req.json();
    const { teacherOverride } = body as {
      teacherOverride: Record<string, unknown>;
    };

    if (!teacherOverride) {
      return NextResponse.json(
        { error: "缺少 teacherOverride 参数" },
        { status: 400 }
      );
    }

    const session = await prisma.previewSession.findUnique({
      where: { id },
    });

    if (!session) {
      return NextResponse.json(
        { error: "预习会话不存在" },
        { status: 404 }
      );
    }

    // 合并覆盖（保留已有覆盖字段，替换新字段）
    const existingOverride =
      (session.teacherOverride as Record<string, unknown>) || {};
    const merged = { ...existingOverride, ...teacherOverride };

    await prisma.previewSession.update({
      where: { id },
      data: {
        teacherOverride: merged as any,
        status: "completed",
      },
    });

    return NextResponse.json({
      success: true,
      teacherOverride: merged,
    });
  } catch (error) {
    console.error("[teacher/preview/student]", error);
    return NextResponse.json(
      { error: "保存教师覆盖失败" },
      { status: 500 }
    );
  }
}
