/**
 * GET /api/teacher/preview/overview?nodeId=xxx
 * 教师预习总览 — 班级提交统计 + 平均掌握度 + 薄弱点汇总
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get("nodeId");

    const where: Record<string, unknown> = {};
    if (nodeId) where.nodeId = nodeId;

    // 所有预习会话
    const sessions = await prisma.previewSession.findMany({
      where,
      orderBy: { startedAt: "desc" },
    });

    const total = sessions.length;
    const submitted = sessions.filter((s) => s.status !== "active").length;
    const analyzed = sessions.filter(
      (s) => s.status === "analyzed" || s.status === "completed"
    ).length;

    // 聚合掌握度
    let totalMastery = 0;
    let masteryCount = 0;
    const allWeaknesses: Record<string, number> = {};
    const allStruggles: Record<string, number> = {};

    for (const s of sessions) {
      if (s.aiAnalysis) {
        const analysis = s.aiAnalysis as Record<string, unknown>;
        if (typeof analysis.masteryEstimate === "number") {
          totalMastery += analysis.masteryEstimate;
          masteryCount++;
        }
        for (const w of (analysis.weaknesses as string[]) || []) {
          allWeaknesses[w] = (allWeaknesses[w] || 0) + 1;
        }
        for (const t of (analysis.struggleTopics as string[]) || []) {
          allStruggles[t] = (allStruggles[t] || 0) + 1;
        }
      }
    }

    const avgMastery =
      masteryCount > 0 ? Math.round(totalMastery / masteryCount) : 0;

    // 薄弱点按频率排序
    const weaknessSummary = Object.entries(allWeaknesses)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));

    const struggleSummary = Object.entries(allStruggles)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));

    // 获取所有学生姓名映射
    const users = await prisma.user.findMany({
      where: { role: "student" },
      select: { id: true, name: true },
    });
    const nameMap = new Map(users.map((u) => [u.id, u.name]));

    // 学生列表
    const studentList = sessions.map((s) => ({
      sessionId: s.id,
      userId: s.userId,
      userName: nameMap.get(s.userId) || s.userId,
      nodeId: s.nodeId,
      tier: s.tier,
      status: s.status,
      masteryEstimate:
        (s.aiAnalysis as any)?.masteryEstimate ?? null,
      hasTeacherOverride: !!s.teacherOverride,
      completedAt: s.completedAt,
    }));

    return NextResponse.json({
      stats: {
        total,
        submitted,
        analyzed,
        avgMastery,
      },
      weaknessSummary,
      struggleSummary,
      students: studentList,
    });
  } catch (error) {
    console.error("[teacher/preview/overview]", error);
    return NextResponse.json(
      { error: "获取预习总览失败" },
      { status: 500 }
    );
  }
}
