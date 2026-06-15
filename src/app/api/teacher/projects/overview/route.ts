/**
 * GET /api/teacher/projects/overview
 * 班级项目总览（提交数/待批阅/平均分）
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get("nodeId");

    const where: Record<string, unknown> = {};
    if (nodeId) where.nodeId = nodeId;

    const sessions = await prisma.projectSession.findMany({
      where,
      orderBy: { startedAt: "desc" },
    });

    const total = sessions.length;
    const submitted = sessions.filter(
      (s) => s.status !== "in_progress"
    ).length;
    const reviewed = sessions.filter(
      (s) => s.status === "reviewed" || s.status === "feedback_done"
    ).length;
    const feedbackDone = sessions.filter(
      (s) => s.status === "feedback_done"
    ).length;

    // 计算平均分
    let totalAvgScore = 0;
    let scoreCount = 0;
    for (const s of sessions) {
      if (s.aiInitialReview) {
        const review = s.aiInitialReview as Record<string, number>;
        const avg =
          ((review.innovation || 0) +
            (review.practicality || 0) +
            (review.completeness || 0) +
            (review.difficulty || 0)) /
          4;
        totalAvgScore += avg;
        scoreCount++;
      }
    }
    const avgScore = scoreCount > 0 ? Math.round(totalAvgScore / scoreCount) : 0;

    // 获取所有学生姓名映射
    const users = await prisma.user.findMany({
      where: { role: "student" },
      select: { id: true, name: true },
    });
    const nameMap = new Map(users.map((u) => [u.id, u.name]));

    const studentList = sessions.map((s) => ({
      id: s.id,
      userId: s.userId,
      userName: nameMap.get(s.userId) || s.userId,
      nodeId: s.nodeId,
      status: s.status,
      hasAiReview: !!s.aiInitialReview,
      hasTeacherReview: !!s.teacherReview,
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
      submittedAt: s.submittedAt,
    }));

    return NextResponse.json({
      stats: { total, submitted, reviewed, feedbackDone, avgScore },
      students: studentList,
    });
  } catch (error) {
    console.error("[teacher/projects/overview]", error);
    return NextResponse.json(
      { error: "获取项目总览失败" },
      { status: 500 }
    );
  }
}
