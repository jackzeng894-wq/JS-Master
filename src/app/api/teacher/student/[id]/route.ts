/**
 * GET /api/teacher/student/[id]
 *
 * 教师端 — 单个学生详情（画像 + 分数对比 + 学习时间线）
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { getClassAverages } from "@/server/data/knowledge";

// 学习行为中文映射
const ACTION_LABELS: Record<string, string> = {
  view_knowledge: "浏览知识点",
  generate_resource: "生成学习资源",
  read_resource: "阅读学习资源",
  start_exercise: "开始练习",
  complete_exercise: "完成练习",
  ask_question: "提问",
  view_path: "查看学习路径",
  receive_push: "收到教师推送",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    // 学生基本信息 + 画像
    const user = await prisma.user.findUnique({
      where: { id, role: "student" },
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
      },
    });

    if (!user) {
      return NextResponse.json({ error: "学生不存在" }, { status: 404 });
    }

    const profileData = (user.profile?.profileData || {}) as Record<string, unknown>;
    const knowledgeScores = (user.profile?.knowledgeScores || {}) as Record<string, number | null>;

    // 学习时间线（最近 30 条）
    const records = await prisma.learningRecord.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        action: true,
        nodeId: true,
        metadata: true,
        createdAt: true,
      },
    });

    // 格式化时间线
    const graph = loadKnowledgeGraph();
    const timeline = records.map((r) => {
      const node = r.nodeId ? graph.nodes.find((n) => n.id === r.nodeId) : null;
      const metadata = r.metadata as Record<string, unknown> | null;

      return {
        date: r.createdAt.toISOString().split("T")[0],
        time: r.createdAt.toISOString(),
        action: ACTION_LABELS[r.action] || r.action,
        nodeName: node?.name || r.nodeId || "全局",
        detail: metadata?.detail || metadata?.resourceType || "",
        score:
          r.nodeId && knowledgeScores[r.nodeId] != null
            ? knowledgeScores[r.nodeId]
            : null,
      };
    });

    // 全班平均分（使用共享数据访问层）
    const classAvg = await getClassAverages();

    return NextResponse.json({
      student: {
        id: user.id,
        name: user.name,
        email: user.email,
        profile: profileData,
        knowledgeScores,
      },
      timeline,
      classAvg,
    });
  } catch (error) {
    console.error("[teacher/student]", error);
    return NextResponse.json(
      { error: "获取学生详情失败" },
      { status: 500 }
    );
  }
}
