/**
 * POST /api/teacher/preview/publish
 * 教师发布预习资源
 */

import { NextRequest, NextResponse } from "next/server";
import { saveClassSettings } from "@/server/settings/class-settings";

export async function POST(req: NextRequest) {
  try {
    const { nodeId } = await req.json();

    if (!nodeId) {
      return NextResponse.json(
        { error: "缺少 nodeId 参数" },
        { status: 400 }
      );
    }

    const settings = saveClassSettings({ publishedPreviewId: nodeId });

    return NextResponse.json({
      success: true,
      publishedPreviewId: settings.publishedPreviewId,
    });
  } catch (error) {
    console.error("[teacher/preview/publish]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "发布失败" },
      { status: 500 }
    );
  }
}
