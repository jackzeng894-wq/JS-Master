/**
 * POST /api/student/project/[id]/submit
 * 提交项目报告 → 触发异步 AI 初评
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { evaluateProject } from "@/server/agents/evaluator";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { reportContent, onlineCode = "" } = await req.json();

    if (!reportContent) {
      return NextResponse.json(
        { error: "缺少报告内容" },
        { status: 400 }
      );
    }

    const session = await prisma.projectSession.findUnique({
      where: { id: params.id },
    });

    if (!session) {
      return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    }

    if (session.status !== "in_progress") {
      return NextResponse.json(
        { error: "该项目已提交过" },
        { status: 400 }
      );
    }

    // 保存报告内容 + 在线代码
    const codeSubmission = {
      ...(session.codeSubmission as Record<string, unknown>),
      onlineCode,
    };

    await prisma.projectSession.update({
      where: { id: params.id },
      data: {
        reportContent: reportContent as any,
        codeSubmission: codeSubmission as any,
        status: "submitted",
        submittedAt: new Date(),
      },
    });

    // 异步 AI 初评（同步等待最多30秒，给用户即时反馈）
    let aiReview = null;
    try {
      const graph = loadKnowledgeGraph();
      const node = graph.nodes.find((n) => n.id === session.nodeId);

      aiReview = await evaluateProject({
        codeSubmission: codeSubmission as any,
        markedLines: (session.markedLines as any) || [],
        reportContent,
        nodeName: node?.name ?? session.nodeId,
      });

      // 保存 AI 初评
      await prisma.projectSession.update({
        where: { id: params.id },
        data: {
          aiInitialReview: aiReview as any,
          status: "reviewed",
          reviewedAt: new Date(),
        },
      });
    } catch (evalError) {
      console.error("[project/submit] AI 初评失败", evalError);
      // 初评失败不阻塞提交，教师后续可手动评
    }

    // 创建 LearningRecord
    await prisma.learningRecord.create({
      data: {
        userId: session.userId,
        nodeId: session.nodeId,
        action: "project_submit",
        metadata: {
          projectId: params.id,
          hasAiReview: !!aiReview,
        } as any,
      },
    });

    return NextResponse.json({
      success: true,
      status: aiReview ? "reviewed" : "submitted",
      aiReview,
    });
  } catch (error) {
    console.error("[student/project/[id]/submit]", error);
    return NextResponse.json(
      { error: "提交项目失败" },
      { status: 500 }
    );
  }
}
