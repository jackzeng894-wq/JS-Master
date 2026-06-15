/**
 * GET /api/student/project/[id]/guide
 * 获取项目指导书
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await prisma.projectSession.findUnique({
      where: { id: params.id },
      select: { id: true, nodeId: true, guideContent: true },
    });

    if (!session) {
      return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    }

    return NextResponse.json({ id: session.id, guide: session.guideContent });
  } catch (error) {
    console.error("[student/project/[id]/guide]", error);
    return NextResponse.json(
      { error: "获取指导书失败" },
      { status: 500 }
    );
  }
}
