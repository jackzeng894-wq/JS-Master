/**
 * POST /api/student/preview/submit
 * 提交预习结果 → 触发 Analyzer Agent 分析 → 更新学情
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { analyzePreviewSession } from "@/server/agents/analyzer";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { logger } from "@/server/logger";

export async function POST(req: NextRequest) {
  try {
    const {
      sessionId,
      quizAnswers = [],
      summary = "",
      chatMessages = [],
      userId = "student-demo",
    } = await req.json();

    if (!sessionId) {
      return NextResponse.json(
        { error: "缺少 sessionId 参数" },
        { status: 400 }
      );
    }

    // 获取会话
    const session = await prisma.previewSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return NextResponse.json(
        { error: "预习会话不存在" },
        { status: 404 }
      );
    }

    if (session.userId !== userId) {
      return NextResponse.json(
        { error: "无权操作此会话" },
        { status: 403 }
      );
    }

    // 🆕 幂等保护：已提交的会话拒绝重复提交
    if (session.status !== "created" && session.status !== "in_progress") {
      return NextResponse.json(
        { success: true, sessionId, analysis: session.aiAnalysis, message: "会话已提交过" },
        { status: 200 },
      );
    }

    // 更新会话数据
    const graph = loadKnowledgeGraph();
    const node = graph.nodes.find((n) => n.id === session.nodeId);

    await prisma.previewSession.update({
      where: { id: sessionId },
      data: {
        chatMessages: chatMessages as any,
        quizAnswers: quizAnswers as any,
        summary,
        status: "submitted",
        completedAt: new Date(),
      },
    });

    // 调用 Analyzer Agent（同步等待最多 30 秒）
    let analysis = null;
    try {
      analysis = await analyzePreviewSession({
        nodeName: node?.name ?? session.nodeId,
        chatMessages,
        quizAnswers,
        summary,
        markedLines: [],
      });
    } catch (analyzerError) {
      logger.warn("PreviewSubmit", "Analyzer 失败，使用降级分析", {
        error: String(analyzerError),
      });
      analysis = {
        masteryEstimate: 50,
        strengths: ["预习完成"],
        weaknesses: ["自动分析暂时不可用"],
        profileUpdate: { knowledgeLevel: 0 },
        struggleTopics: [],
        recommendedReview: [],
        textSummary: "AI 分析暂时不可用，请教师手动评估。",
      };
    }

    // 保存 AI 分析结果
    await prisma.previewSession.update({
      where: { id: sessionId },
      data: {
        aiAnalysis: analysis as any,
        profileDelta: analysis.profileUpdate as any,
        status: "analyzed",
      },
    });

    // 更新 StudentProfile.profileData（6 维增量 + 钳位 0-100）
    const profile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: { profileData: true, knowledgeScores: true },
    });

    const profileData =
      (profile?.profileData as Record<string, number>) || {};
    const knowledgeScores =
      (profile?.knowledgeScores as Record<string, number | null>) || {};

    // 应用 6 维增量
    if (analysis.profileUpdate) {
      for (const [key, delta] of Object.entries(analysis.profileUpdate)) {
        if (typeof delta === "number") {
          const current = profileData[key] ?? 0;
          profileData[key] = Math.max(
            0,
            Math.min(100, current + delta)
          );
        }
      }
    }

    // 更新知识掌握度
    knowledgeScores[session.nodeId] = analysis.masteryEstimate;

    await prisma.studentProfile.upsert({
      where: { userId },
      create: {
        userId,
        profileData: profileData as any,
        knowledgeScores: knowledgeScores as any,
      },
      update: {
        profileData: profileData as any,
        knowledgeScores: knowledgeScores as any,
      },
    });

    // 创建 LearningRecord
    await prisma.learningRecord.create({
      data: {
        userId,
        nodeId: session.nodeId,
        action: "preview_complete",
        metadata: {
          sessionId,
          masteryEstimate: analysis.masteryEstimate,
          strengths: analysis.strengths,
          weaknesses: analysis.weaknesses,
        } as any,
      },
    });

    return NextResponse.json({
      success: true,
      sessionId,
      analysis,
      profileUpdate: analysis.profileUpdate,
    });
  } catch (error) {
    logger.error("PreviewSubmit", "提交预览失败", { error: String(error) });
    return NextResponse.json(
      { error: "提交预习失败" },
      { status: 500 }
    );
  }
}
