/**
 * JS 知识图谱加载与查询
 */

import fs from "fs";
import path from "path";

export interface KnowledgeNode {
  id: string;
  name: string;
  level: "beginner" | "intermediate" | "advanced";
  category: string;
  description: string;
  parentId: string | null;
  prerequisites: string[];
  orderIndex: number;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
  relation: "前置依赖" | "关联" | "深度延伸";
}

export interface KnowledgeGraph {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}

let cachedGraph: KnowledgeGraph | null = null;

/**
 * 加载知识图谱
 */
export function loadKnowledgeGraph(): KnowledgeGraph {
  if (cachedGraph) return cachedGraph;

  const filePath = path.join(process.cwd(), "data", "knowledge-graph.json");
  const raw = JSON.parse(fs.readFileSync(filePath, "utf-8"));

  // 从 prerequisites 自动生成 edges
  const edges: KnowledgeEdge[] = [];
  for (const node of raw.nodes) {
    for (const prereq of node.prerequisites) {
      edges.push({
        from: prereq,
        to: node.id,
        relation: "前置依赖",
      });
    }
  }

  cachedGraph = { nodes: raw.nodes, edges };
  return cachedGraph;
}

/**
 * 按层级获取节点
 */
export function getNodesByLevel(
  level: "beginner" | "intermediate" | "advanced"
): KnowledgeNode[] {
  const graph = loadKnowledgeGraph();
  return graph.nodes.filter((n) => n.level === level);
}

/**
 * 获取节点的前置依赖链（递归）
 */
export function getPrerequisiteChain(nodeId: string): string[] {
  const graph = loadKnowledgeGraph();
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (!node) return [];

  const chain = new Set<string>();
  const visited = new Set<string>();

  function walk(id: string) {
    if (visited.has(id)) return;
    visited.add(id);
    const n = graph!.nodes.find((x) => x.id === id);
    if (!n) return;
    for (const prereq of n.prerequisites) {
      chain.add(prereq);
      walk(prereq);
    }
  }

  walk(nodeId);
  return Array.from(chain);
}

/**
 * 获取节点的后继节点（哪些节点依赖它）
 */
export function getDependents(nodeId: string): KnowledgeNode[] {
  const graph = loadKnowledgeGraph();
  return graph.nodes.filter((n) => n.prerequisites.includes(nodeId));
}

/**
 * 基于掌握度分数计算推荐学习路径
 * 返回排序后的节点 ID 列表（按优先级）
 */
export function calculateLearningPath(
  knowledgeScores: Record<string, number | null>,
  currentLevel: "beginner" | "intermediate" | "advanced"
): { nodeId: string; priority: "high" | "medium" | "low"; reason: string }[] {
  const graph = loadKnowledgeGraph();
  const result: {
    nodeId: string;
    priority: "high" | "medium" | "low";
    reason: string;
  }[] = [];

  for (const node of graph.nodes) {
    if (node.level !== currentLevel) continue;

    const score = knowledgeScores[node.id];

    if (score === null || score === undefined) {
      // 未学习 — 检查前置条件
      const prereqsReady = node.prerequisites.every(
        (p) => (knowledgeScores[p] ?? 0) >= 60
      );
      result.push({
        nodeId: node.id,
        priority: prereqsReady ? "high" : "medium",
        reason: prereqsReady ? "前置知识已掌握，可开始学习" : "建议先学习前置知识",
      });
    } else if (score < 40) {
      // 薄弱点 — 最高优先级
      result.push({
        nodeId: node.id,
        priority: "high",
        reason: `当前掌握度仅 ${score}%，需要重点加强`,
      });
    } else if (score < 70) {
      result.push({
        nodeId: node.id,
        priority: "medium",
        reason: `掌握度 ${score}%，可继续巩固`,
      });
    } else {
      result.push({
        nodeId: node.id,
        priority: "low",
        reason: `已掌握（${score}%）`,
      });
    }
  }

  // 排序：high > medium > low
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  result.sort(
    (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
  );

  return result;
}

/**
 * 获取知识图谱的统计摘要
 */
export function getGraphSummary(): {
  totalNodes: number;
  byLevel: Record<string, number>;
  byCategory: Record<string, number>;
} {
  const graph = loadKnowledgeGraph();
  const byLevel: Record<string, number> = {};
  const byCategory: Record<string, number> = {};

  for (const node of graph.nodes) {
    byLevel[node.level] = (byLevel[node.level] || 0) + 1;
    byCategory[node.category] = (byCategory[node.category] || 0) + 1;
  }

  return {
    totalNodes: graph.nodes.length,
    byLevel,
    byCategory,
  };
}
