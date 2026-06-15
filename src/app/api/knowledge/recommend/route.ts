/**
 * GET /api/knowledge/recommend?userId=xxx
 * 返回推荐学习的知识点列表（前置已掌握 + 自身未掌握）
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { loadClassSettings } from "@/server/settings/class-settings";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "student-demo";

    // 获取学生掌握度分数
    const profile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: { knowledgeScores: true },
    });
    const scores =
      (profile?.knowledgeScores as Record<string, number | null>) || {};

    // 获取班级进度
    const settings = loadClassSettings();
    const progressNodeId = settings.currentKnowledgeNodeId;

    const graph = loadKnowledgeGraph();

    // 找到进度节点的 orderIndex
    const progressNode = graph.nodes.find((n) => n.id === progressNodeId);
    const progressOrder = progressNode?.orderIndex ?? 0;

    const recommendations: Array<{
      nodeId: string;
      name: string;
      priority: "high" | "medium" | "low";
      reason: string;
    }> = [];

    for (const node of graph.nodes) {
      // 跳过已掌握的（≥60分）
      if ((scores[node.id] ?? 0) >= 60) continue;

      // 跳过进度之后被锁定的节点
      if (node.orderIndex > progressOrder) continue;

      // 检查所有前置是否已掌握（≥60分）
      const prereqsReady = node.prerequisites.every(
        (p) => (scores[p] ?? 0) >= 60
      );

      if (!prereqsReady) continue;

      // 优先级：orderIndex 越接近 progressOrder 越高
      const distance = progressOrder - node.orderIndex;

      recommendations.push({
        nodeId: node.id,
        name: node.name,
        priority: distance === 0 ? "high" : distance <= 2 ? "medium" : "low",
        reason:
          distance === 0
            ? "当前教学进度，建议立即预习"
            : "前置知识已掌握，可提前学习",
      });
    }

    // 排序：high → medium → low
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    recommendations.sort(
      (a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
    );

    return NextResponse.json({ recommendations: recommendations.slice(0, 5) });
  } catch (error) {
    console.error("[knowledge/recommend]", error);
    return NextResponse.json(
      { error: "获取推荐列表失败" },
      { status: 500 }
    );
  }
}
