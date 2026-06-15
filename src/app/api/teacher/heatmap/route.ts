/**
 * GET /api/teacher/heatmap
 *
 * 教师仪表盘 — 班级知识热力图数据
 * 聚合所有 StudentProfile.knowledgeScores，按 nodeId 计算平均分
 */

import { NextRequest, NextResponse } from "next/server";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { getClassAverages } from "@/server/data/knowledge";
import { prisma } from "@/server/db/prisma";

export async function GET(_req: NextRequest) {
  try {
    const graph = loadKnowledgeGraph();
    const classAvg = await getClassAverages();

    // studentCount per node — 单独的轻量查询
    const profiles = await prisma.studentProfile.findMany({
      select: { knowledgeScores: true },
    });

    const heatmap = graph.nodes.map((node) => {
      const studentCount = profiles.filter((p) => {
        const s = (p.knowledgeScores as Record<string, number | null>)?.[node.id];
        return s !== null && s !== undefined;
      }).length;

      return {
        nodeId: node.id,
        nodeName: node.name,
        level: node.level,
        category: node.category,
        avgScore: classAvg[node.id] || null,
        studentCount,
      };
    });

    return NextResponse.json({ heatmap });
  } catch (error) {
    console.error("[teacher/heatmap]", error);
    return NextResponse.json(
      { error: "获取热力图数据失败" },
      { status: 500 }
    );
  }
}
