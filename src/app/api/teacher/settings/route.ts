/**
 * GET/PUT /api/teacher/settings
 * 班级设置（教学进度指针）读写
 */

import { NextRequest, NextResponse } from "next/server";
import {
  loadClassSettings,
  saveClassSettings,
} from "@/server/settings/class-settings";

export async function GET() {
  try {
    const settings = loadClassSettings();
    return NextResponse.json(settings);
  } catch (error) {
    console.error("[teacher/settings]", error);
    return NextResponse.json(
      { error: "获取班级设置失败" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const updates: { currentKnowledgeNodeId?: string } = {};

    if (typeof body.currentKnowledgeNodeId === "string") {
      updates.currentKnowledgeNodeId = body.currentKnowledgeNodeId;
    }

    const settings = saveClassSettings(updates);
    return NextResponse.json(settings);
  } catch (error) {
    console.error("[teacher/settings]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "保存设置失败" },
      { status: 400 }
    );
  }
}
