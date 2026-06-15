/**
 * POST /api/student/project/[id]/upload
 * 上传项目文件 → uploads/projects/{sessionId}/
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import fs from "fs";
import path from "path";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "缺少文件" }, { status: 400 });
    }

    // 限制文件大小 (5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "文件大小不能超过 5MB" },
        { status: 400 }
      );
    }

    // 保存到本地
    const uploadDir = path.join(process.cwd(), "uploads", "projects", params.id);
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const fileName = `${Date.now()}_${file.name}`;
    const filePath = path.join(uploadDir, fileName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    // 更新数据库记录
    const session = await prisma.projectSession.findUnique({
      where: { id: params.id },
    });

    if (session) {
      const existing = (session.codeSubmission as Record<string, unknown>) || {};
      const files = (existing.files as Array<Record<string, string>>) || [];
      files.push({
        originalName: file.name,
        savedPath: `uploads/projects/${params.id}/${fileName}`,
        size: String(file.size),
        uploadedAt: new Date().toISOString(),
      });

      await prisma.projectSession.update({
        where: { id: params.id },
        data: {
          codeSubmission: { ...existing, files } as any,
        },
      });
    }

    return NextResponse.json({
      success: true,
      fileName: file.name,
      path: `uploads/projects/${params.id}/${fileName}`,
    });
  } catch (error) {
    console.error("[student/project/[id]/upload]", error);
    return NextResponse.json(
      { error: "文件上传失败" },
      { status: 500 }
    );
  }
}
