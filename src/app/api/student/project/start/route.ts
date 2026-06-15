/**
 * POST /api/student/project/start
 * 创建项目会话 + 生成个性化项目指导书
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { generateProjectGuide } from "@/server/agents/evaluator";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export async function POST(req: NextRequest) {
  try {
    const { nodeId, userId = "student-demo" } = await req.json();

    if (!nodeId) {
      return NextResponse.json({ error: "缺少 nodeId" }, { status: 400 });
    }

    // 查找已完成预习的 PreviewSession
    const previewSession = await prisma.previewSession.findFirst({
      where: { userId, nodeId, status: { in: ["analyzed", "completed"] } },
      orderBy: { completedAt: "desc" },
    });

    // 获取学生掌握度
    const profile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: { knowledgeScores: true },
    });
    const knowledgeScores =
      (profile?.knowledgeScores as Record<string, number | null>) || {};

    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === nodeId);

    // 生成个性化指导书
    let guideContent: Record<string, unknown> = {};
    try {
      const guide = await generateProjectGuide({
        nodeName: node?.name ?? nodeId,
        knowledgeScores,
        previewAnalysis: previewSession?.aiAnalysis as any,
      });
      guideContent = {
        ...guide,
        nodeName: node?.name ?? nodeId,
        generatedAt: new Date().toISOString(),
      };
    } catch (e) {
      console.error("[project/start] 指导书生成失败，使用默认模板", e);
      guideContent = {
        background: `请基于「${node?.name ?? nodeId}」知识点完成一个实践项目。`,
        objectives: ["巩固知识点理解", "提升编码实践能力"],
        techStack: [node?.name ?? nodeId, "JavaScript", "HTML/CSS"],
        requirements: ["实现核心功能", "编写项目报告"],
        deliverables: ["源代码", "项目报告"],
        rubric: [
          { dimension: "创新性", weight: 25, criteria: "解决方案的新颖程度" },
          { dimension: "实用性", weight: 25, criteria: "代码可运行和可维护" },
          { dimension: "完整性", weight: 25, criteria: "功能实现和边界处理" },
          { dimension: "难度", weight: 25, criteria: "技术挑战程度" },
        ],
        nodeName: node?.name ?? nodeId,
        generatedAt: new Date().toISOString(),
      };
    }

    // 创建 ProjectSession
    const session = await prisma.projectSession.create({
      data: {
        userId,
        nodeId,
        previewSessionId: previewSession?.id ?? null,
        guideContent: guideContent as any,
      },
    });

    // 创建 LearningRecord
    await prisma.learningRecord.create({
      data: {
        userId,
        nodeId,
        action: "project_start",
        metadata: { sessionId: session.id } as any,
      },
    });

    return NextResponse.json({
      session,
      guide: guideContent,
      nodeName: node?.name ?? nodeId,
    });
  } catch (error) {
    console.error("[student/project/start]", error);
    return NextResponse.json(
      { error: "创建项目会话失败" },
      { status: 500 }
    );
  }
}
