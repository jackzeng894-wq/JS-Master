/**
 * GET /api/teacher/students
 *
 * 教师仪表盘 — 学生列表（含状态计算）
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

const TOTAL_NODES = 18;

export async function GET(_req: NextRequest) {
  try {
    const users = await prisma.user.findMany({
      where: { role: "student" },
      select: {
        id: true,
        name: true,
        email: true,
        profile: {
          select: {
            profileData: true,
            knowledgeScores: true,
          },
        },
        learningRecords: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });

    const now = Date.now();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;

    const students = users.map((u) => {
      const profileData = (u.profile?.profileData || {}) as Record<string, unknown>;
      const knowledgeScores = (u.profile?.knowledgeScores || {}) as Record<string, number | null>;
      const lastRecord = u.learningRecords[0];

      // 层级
      const level = (profileData.knowledgeLevel as string) || "beginner";

      // 进度百分比
      const completedCount = Object.values(knowledgeScores).filter(
        (s) => s !== null && s !== undefined && s >= 60
      ).length;
      const progress = Math.round((completedCount / TOTAL_NODES) * 100);

      // 最后活跃
      let lastActive: string;
      if (!lastRecord) {
        lastActive = "从未活跃";
      } else {
        const diffMs = now - lastRecord.createdAt.getTime();
        const diffMin = Math.floor(diffMs / 60000);
        const diffHour = Math.floor(diffMs / 3600000);
        const diffDay = Math.floor(diffMs / 86400000);
        if (diffMin < 1) lastActive = "刚刚";
        else if (diffMin < 60) lastActive = `${diffMin} 分钟前`;
        else if (diffHour < 24) lastActive = `${diffHour} 小时前`;
        else lastActive = `${diffDay} 天前`;
      }

      // 薄弱点
      const weakPoints = (profileData.weakPoints as string[]) || [];

      // 状态计算
      const daysSinceActive = lastRecord
        ? (now - lastRecord.createdAt.getTime()) / 86400000
        : Infinity;
      let status: "active" | "warning" | "danger";
      if (weakPoints.length > 0 && (daysSinceActive > 3 || progress < 30)) {
        status = "danger";
      } else if (weakPoints.length > 0 || progress < 50) {
        status = "warning";
      } else {
        status = "active";
      }

      return {
        id: u.id,
        name: u.name,
        level,
        progress,
        lastActive,
        weakPoints,
        status,
      };
    });

    return NextResponse.json(students);
  } catch (error) {
    console.error("[teacher/students]", error);
    return NextResponse.json(
      { error: "获取学生列表失败" },
      { status: 500 }
    );
  }
}
