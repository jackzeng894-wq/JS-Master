/**
 * Prisma Client 单例
 *
 * 首次使用时自动触发知识图谱 JSON → Prisma 同步，
 * 确保 KnowledgeNode 表与 data/knowledge-graph.json 一致。
 */

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  synced: boolean | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * 确保知识图谱已同步（懒加载：每个进程只执行一次）。
 * 在 API 路由中导入 prisma 后调用，或在数据访问层函数中内联调用。
 */
export async function ensurePrismaReady(): Promise<void> {
  if (globalForPrisma.synced) return;
  globalForPrisma.synced = true;
  try {
    // Dynamic import to avoid circular dependency
    const { ensureKnowledgeSynced } = await import("@/server/data/knowledge");
    await ensureKnowledgeSynced();
  } catch (e) {
    console.error("[Prisma] 知识图谱同步失败:", e);
    globalForPrisma.synced = false; // 下次重试
  }
}
