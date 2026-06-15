/**
 * GET /api/teacher/stats
 *
 * 教师仪表盘 — 班级统计概览
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(_req: NextRequest) {
  try {
    // 1. 学生总数
    const totalStudents = await prisma.user.count({
      where: { role: "student" },
    });

    // 2. 活跃学生（近 7 天有学习记录）
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const activeStudentIds = await prisma.learningRecord.findMany({
      where: { createdAt: { gte: sevenDaysAgo } },
      select: { userId: true },
      distinct: ["userId"],
    });
    const activeStudents = activeStudentIds.length;

    // 3. 资源总数
    const totalResources = await prisma.generatedResource.count();

    // 4. 预警学生数（画像中有薄弱点的学生）
    const profiles = await prisma.studentProfile.findMany({
      select: { profileData: true },
    });
    const warningCount = profiles.filter((p) => {
      const data = p.profileData as Record<string, unknown>;
      const weakPoints = data?.weakPoints as string[] | undefined;
      return weakPoints && weakPoints.length > 0;
    }).length;

    return NextResponse.json({
      totalStudents,
      activeStudents,
      totalResources,
      warningCount,
    });
  } catch (error) {
    console.error("[teacher/stats]", error);
    return NextResponse.json(
      { error: "获取统计数据失败" },
      { status: 500 }
    );
  }
}
