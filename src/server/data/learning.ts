/**
 * 学习行为记录数据访问
 *
 * 合并了 7 个路由中重复的 prisma.learningRecord.create 模式。
 * 每个函数封装：创建 + metadata 类型处理 + 字段兜底。
 */

import { prisma } from "@/server/db/prisma";

// ============================================================
// 类型
// ============================================================

/** LearningRecord.action — 对应 Prisma Action 枚举 */
export type LearningAction =
  | "view_knowledge"
  | "generate_resource"
  | "read_resource"
  | "start_exercise"
  | "complete_exercise"
  | "ask_question"
  | "view_path"
  | "receive_push"
  | "preview_start"
  | "preview_complete"
  | "code_marked"
  | "project_start"
  | "project_submit"
  | "project_reviewed";

// ============================================================
// 写入
// ============================================================

/**
 * 记录一条学习行为事件。
 * 替代了 7 个路由中重复的：
 *   await prisma.learningRecord.create({
 *     data: { userId, nodeId, action: "...", metadata: {...} as any },
 *   });
 */
export async function recordLearningEvent(
  userId: string,
  nodeId: string,
  action: LearningAction,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  await prisma.learningRecord.create({
    data: {
      userId,
      nodeId,
      action,
      metadata: metadata as any,
    },
  });
}
