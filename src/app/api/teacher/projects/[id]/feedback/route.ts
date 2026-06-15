/**
 * POST /api/teacher/projects/[id]/feedback
 * 触发 AI 生成最终综合评价反馈
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { generateFinalFeedback } from "@/server/agents/evaluator";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { clamp } from "@/server/agents/utils";

export async function POST(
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

    if (!session.aiInitialReview) {
      return NextResponse.json(
        { error: "请先等待 AI 初评完成" },
        { status: 400 }
      );
    }

    if (!session.teacherReview) {
      return NextResponse.json(
        { error: "请先完成教师评分" },
        { status: 400 }
      );
    }

    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === session.nodeId);

    // 获取学生姓名
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true },
    });

    // 生成综合评价
    let feedback = "";
    try {
      feedback = await generateFinalFeedback({
        aiReview: session.aiInitialReview as any,
        teacherReview: session.teacherReview as any,
        nodeName: node?.name ?? session.nodeId,
        studentName: user?.name,
      });
    } catch (e) {
      console.error("[teacher/projects/feedback] AI 生成失败", e);
      feedback =
        "项目评价已完成。请查看各维度评分的详细说明，如有疑问请与教师沟通。";
    }

    // 保存反馈
    await prisma.projectSession.update({
      where: { id: params.id },
      data: {
        finalFeedback: feedback,
        status: "feedback_done",
      },
    });

    // 创建 LearningRecord
    await prisma.learningRecord.create({
      data: {
        userId: session.userId,
        nodeId: session.nodeId,
        action: "project_reviewed",
        metadata: {
          projectId: params.id,
          teacherReview: session.teacherReview,
        } as any,
      },
    });

    // 更新学生画像（学情增量）
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: session.userId },
      select: { profileData: true },
    });

    if (profile) {
      const profileData =
        (profile.profileData as Record<string, number>) || {};
      const teacherReview = session.teacherReview as Record<string, number>;
      const score = Math.round(
        ((teacherReview?.innovation || 0) +
          (teacherReview?.practicality || 0) +
          (teacherReview?.completeness || 0) +
          (teacherReview?.difficulty || 0)) /
          4
      );

      // 小幅提升编程思维和工程素养
      profileData.thinking = clamp(
        (profileData.thinking || 0) + Math.round(score / 20),
        0,
        100
      );
      profileData.engineering = clamp(
        (profileData.engineering || 0) + Math.round(score / 25),
        0,
        100
      );

      await prisma.studentProfile.update({
        where: { userId: session.userId },
        data: { profileData: profileData as any },
      });
    }

    return NextResponse.json({ success: true, feedback });
  } catch (error) {
    console.error("[teacher/projects/feedback]", error);
    return NextResponse.json(
      { error: "生成反馈失败" },
      { status: 500 }
    );
  }
}
