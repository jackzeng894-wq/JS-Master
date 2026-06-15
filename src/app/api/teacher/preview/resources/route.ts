/**
 * GET /api/teacher/preview/resources?nodeId=xxx
 * 获取已生成的预览资源（按 tier 分组）
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get("nodeId");

    if (!nodeId) {
      return NextResponse.json(
        { error: "缺少 nodeId 参数" },
        { status: 400 }
      );
    }

    const resources = await prisma.generatedResource.findMany({
      where: { nodeId, userId: "teacher-demo" },
      orderBy: { createdAt: "desc" },
    });

    // 按 tier 分组
    const grouped: Record<string, typeof resources> = {};
    for (const r of resources) {
      const content = r.content as Record<string, unknown>;
      const tier = (content.tier as string) || "shared";
      if (!grouped[tier]) grouped[tier] = [];
      grouped[tier].push(r);
    }

    return NextResponse.json({ nodeId, resources: grouped });
  } catch (error) {
    console.error("[teacher/preview/resources]", error);
    return NextResponse.json(
      { error: "获取预览资源失败" },
      { status: 500 }
    );
  }
}
