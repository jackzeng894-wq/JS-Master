/**
 * GET /api/student/pushes
 *
 * 学生端获取教师推送的补救资源列表
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(req: NextRequest) {
  try {
    // 从 cookie/session 获取当前用户 — 简化处理：通过 query param
    const url = new URL(req.url);
    const userId = url.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ error: "缺少 userId" }, { status: 400 });
    }

    // 查询推送记录
    const pushRecords = await prisma.learningRecord.findMany({
      where: {
        userId,
        action: "receive_push",
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    // 获取关联的资源
    const resourceIds = pushRecords
      .map((r) => {
        const meta = r.metadata as Record<string, unknown> | null;
        return meta?.resourceId as string | undefined;
      })
      .filter((id): id is string => !!id);

    const resources = resourceIds.length > 0
      ? await prisma.generatedResource.findMany({
          where: { id: { in: resourceIds } },
        })
      : [];

    const resourceMap: Record<string, typeof resources[0]> = {};
    for (const r of resources) {
      resourceMap[r.id] = r;
    }

    // 组装响应
    const pushes = pushRecords.map((record) => {
      const meta = (record.metadata as Record<string, unknown>) || {};
      const resource = resourceMap[(meta.resourceId as string) || ""];
      return {
        id: record.id,
        nodeId: record.nodeId,
        priority: meta.priority || "normal",
        message: resource?.content
          ? ((resource.content as Record<string, unknown>).personalMessage as string) || ""
          : "",
        resourceType: resource?.resourceType || "practice",
        pushedAt: record.createdAt,
        read: !!meta.readAt,
      };
    });

    return NextResponse.json({ pushes });
  } catch (error) {
    console.error("[Student Pushes] 获取失败:", error);
    return NextResponse.json(
      { error: "获取推送失败", pushes: [] },
      { status: 500 }
    );
  }
}
