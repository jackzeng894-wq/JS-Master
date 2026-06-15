/**
 * POST /api/student/project/[id]/mark-code
 * 标记不懂的代码行
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { line, snippet, reason } = await req.json();

    if (line === undefined || !snippet) {
      return NextResponse.json(
        { error: "缺少 line 或 snippet" },
        { status: 400 }
      );
    }

    const session = await prisma.projectSession.findUnique({
      where: { id: params.id },
    });

    if (!session) {
      return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    }

    const existing = (session.markedLines as Array<Record<string, unknown>>) || [];
    existing.push({
      line,
      snippet,
      reason: reason || "",
      resolved: false,
      markedAt: new Date().toISOString(),
    });

    await prisma.projectSession.update({
      where: { id: params.id },
      data: { markedLines: existing as any },
    });

    // 创建 LearningRecord
    await prisma.learningRecord.create({
      data: {
        userId: session.userId,
        nodeId: session.nodeId,
        action: "code_marked",
        metadata: { projectId: params.id, line, snippet } as any,
      },
    });

    return NextResponse.json({ success: true, count: existing.length });
  } catch (error) {
    console.error("[student/project/[id]/mark-code]", error);
    return NextResponse.json(
      { error: "标记代码失败" },
      { status: 500 }
    );
  }
}
