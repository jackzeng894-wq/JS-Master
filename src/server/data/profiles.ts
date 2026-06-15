/**
 * 学生画像数据访问
 *
 * 合并了之前散落在 11 个路由文件中的重复 Prisma 查询模式。
 * 每个函数封装：查询 + Prisma Json 字段类型断言 + 兜底值。
 */

import { prisma } from "@/server/db/prisma";

// ============================================================
// 类型
// ============================================================

export interface KnowledgeScores {
  [nodeId: string]: number | null;
}

export interface StudentProfileData {
  profileData: Record<string, unknown>;
  knowledgeScores: KnowledgeScores;
}

// ============================================================
// 查询函数
// ============================================================

/**
 * 获取学生的知识点掌握度。
 * 替代了 11 个路由中重复的：
 *   const profile = await prisma.studentProfile.findUnique({ where: { userId }, select: { knowledgeScores: true } });
 *   const knowledgeScores = (profile?.knowledgeScores as Record<string, number | null>) || {};
 */
export async function getStudentKnowledgeScores(userId: string): Promise<KnowledgeScores> {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    select: { knowledgeScores: true },
  });
  return (profile?.knowledgeScores as KnowledgeScores) || {};
}

/**
 * 获取学生完整画像数据（profileData + knowledgeScores）。
 * 替代了 6 个路由中重复的 profileData 断言链：
 *   const profileData = (profile?.profileData as Record<string, unknown>) || {};
 *   const knowledgeScores = (profile?.knowledgeScores as Record<string, number | null>) || {};
 */
export async function getStudentProfile(userId: string): Promise<StudentProfileData> {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    select: { profileData: true, knowledgeScores: true },
  });
  return {
    profileData: (profile?.profileData as Record<string, unknown>) || {},
    knowledgeScores: (profile?.knowledgeScores as KnowledgeScores) || {},
  };
}

/**
 * 从 knowledgeScores 中提取薄弱知识点的 ID 列表（分数 < threshold）。
 */
export function extractWeakPoints(
  knowledgeScores: KnowledgeScores,
  threshold: number = 60
): string[] {
  const weakPoints: string[] = [];
  for (const [nodeId, score] of Object.entries(knowledgeScores)) {
    if (typeof score === "number" && score < threshold) {
      weakPoints.push(nodeId);
    }
  }
  return weakPoints;
}
