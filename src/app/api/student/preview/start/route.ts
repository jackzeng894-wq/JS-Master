/**
 * POST /api/student/preview/start
 * 创建预习会话，返回适配学生层次的预习资料
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loadClassSettings } from "@/server/settings/class-settings";
import { getNodeInfo } from "@/server/data/knowledge";
import { recordLearningEvent } from "@/server/data/learning";

export async function POST(req: NextRequest) {
  try {
    const { nodeId, userId = "student-demo" } = await req.json();

    if (!nodeId) {
      return NextResponse.json(
        { error: "缺少 nodeId 参数" },
        { status: 400 }
      );
    }

    const nodeInfo = getNodeInfo(nodeId);

    // 检查是否已发布预览资源
    const settings = loadClassSettings();
    if (settings.publishedPreviewId !== nodeId) {
      return NextResponse.json(
        { error: "该知识点的预习资源尚未发布" },
        { status: 403 }
      );
    }

    // 检查是否已有活跃会话
    const existing = await prisma.previewSession.findFirst({
      where: { userId, nodeId, status: "active" },
    });
    if (existing) {
      const resources = await prisma.generatedResource.findMany({
        where: { nodeId, userId: "teacher-demo" },
      });

      return NextResponse.json({
        session: existing,
        nodeName: nodeInfo.name,
        resources,
      });
    }

    // 计算学生分层
    const profile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: { profileData: true },
    });

    const profileData =
      (profile?.profileData as Record<string, unknown>) || {};
    const dims = [
      "knowledgeLevel",
      "progress",
      "weakPoints",
      "learningFrequency",
      "resourcePreference",
      "recentInterests",
    ];
    let totalScore = 0;
    let dimCount = 0;
    for (const dim of dims) {
      const val = (profileData as any)?.[dim];
      if (typeof val === "number") {
        totalScore += val;
        dimCount++;
      }
    }
    const avgScore = dimCount > 0 ? totalScore / dimCount : 0;

    const tier =
      avgScore < 40 ? "basic" : avgScore < 70 ? "standard" : "challenge";

    // 创建会话
    const session = await prisma.previewSession.create({
      data: { userId, nodeId, tier },
    });

    // 获取该节点已生成的资源（按 tier 筛选或取 shared + 该层）
    const allResources = await prisma.generatedResource.findMany({
      where: { nodeId, userId: "teacher-demo" },
    });

    // 过滤：shared (tier undefined) 或 匹配学生 tier
    const filteredResources = allResources.filter((r) => {
      const content = r.content as Record<string, unknown>;
      const rtier = content.tier as string | undefined;
      return !rtier || rtier === tier || rtier === "shared";
    });

    await recordLearningEvent(userId, nodeId, "preview_start", {
      sessionId: session.id,
      tier,
    });

    return NextResponse.json({
      session,
      nodeName: nodeInfo.name,
      tier,
      resources: filteredResources,
    });
  } catch (error) {
    console.error("[student/preview/start]", error);
    return NextResponse.json(
      { error: "创建预习会话失败" },
      { status: 500 }
    );
  }
}
