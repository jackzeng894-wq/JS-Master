/**
 * 知识点数据访问
 *
 * 合并了散落在 10+ 个路由中的知识图谱节点查找 + 班级平均值计算模式。
 */

import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { prisma } from "@/server/db/prisma";
import type { KnowledgeScores } from "@/server/data/profiles";

// ============================================================
// 类型
// ============================================================

export interface NodeInfo {
  id: string;
  name: string;
  level: "beginner" | "intermediate" | "advanced";
}

// ============================================================
// 节点查找
// ============================================================

/**
 * 根据知识点 ID 获取节点信息（含名称兜底）。
 * 替代了 10+ 个路由中重复的：
 *   const graph = loadKnowledgeGraph();
 *   const node = graph.nodes.find((n) => n.id === nodeId);
 *   const nodeName = node?.name ?? nodeId;
 */
export function getNodeInfo(nodeId: string): NodeInfo {
  const graph = loadKnowledgeGraph();
  const node = graph.nodes.find((n) => n.id === nodeId);
  return {
    id: nodeId,
    name: node?.name ?? nodeId,
    level: (node?.level as NodeInfo["level"]) || "intermediate",
  };
}

// ============================================================
// 班级统计
// ============================================================

/**
 * 计算全班各知识点的平均掌握度。
 * 替代了 teacher/student/[id]、teacher/report、teacher/heatmap 中
 * 3 份逐字节相同的 15 行聚合逻辑。
 */
export async function getClassAverages(): Promise<Record<string, number>> {
  const graph = loadKnowledgeGraph();
  const profiles = await prisma.studentProfile.findMany({
    where: { user: { role: "student" } },
    select: { knowledgeScores: true },
  });

  const classAvg: Record<string, number> = {};

  for (const node of graph.nodes) {
    const scores = profiles
      .map((p) => {
        const s = (p.knowledgeScores as KnowledgeScores)?.[node.id];
        return s;
      })
      .filter((s): s is number => s !== null && s !== undefined);

    classAvg[node.id] =
      scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 0;
  }

  return classAvg;
}

// ============================================================
// 知识图谱同步：JSON → Prisma
// ============================================================

/**
 * 将 data/knowledge-graph.json 同步到 Prisma KnowledgeNode 表。
 *
 * 在服务启动时（首次请求）自动调用一次，确保 DB 与 JSON 源一致。
 * JSON 文件仍是唯一数据源；Prisma 是同步后的缓存副本。
 *
 * @returns 创建和更新的节点数量
 */
export async function syncKnowledgeGraphToPrisma(): Promise<{
  created: number;
  updated: number;
}> {
  const graph = loadKnowledgeGraph();
  let created = 0;
  let updated = 0;

  for (const node of graph.nodes) {
    const existing = await prisma.knowledgeNode.findUnique({
      where: { id: node.id },
      select: { id: true },
    });

    const data = {
      name: node.name,
      level: node.level as "beginner" | "intermediate" | "advanced",
      category: node.category,
      description: node.description || null,
      parentId: node.parentId || null,
      prerequisites: node.prerequisites || [],
      orderIndex: node.orderIndex ?? 0,
    };

    if (existing) {
      await prisma.knowledgeNode.update({ where: { id: node.id }, data });
      updated++;
    } else {
      await prisma.knowledgeNode.create({ data: { id: node.id, ...data } });
      created++;
    }
  }

  if (created > 0 || updated > 0) {
    console.log(
      `[Knowledge Sync] JSON → Prisma 同步完成：创建 ${created} 个，更新 ${updated} 个，共 ${graph.nodes.length} 个节点`
    );
  }

  return { created, updated };
}

/** 首次请求标记 — 确保同步只执行一次 */
let syncRan = false;

/**
 * 在应用启动时同步一次知识图谱（懒加载：首次调用时触发）。
 * 后续调用直接跳过。
 */
export async function ensureKnowledgeSynced(): Promise<void> {
  if (syncRan) return;
  syncRan = true;
  try {
    await syncKnowledgeGraphToPrisma();
  } catch (e) {
    console.error("[Knowledge Sync] 同步失败（将继续使用 JSON 文件作为数据源）:", e);
    syncRan = false; // 下次重试
  }
}
