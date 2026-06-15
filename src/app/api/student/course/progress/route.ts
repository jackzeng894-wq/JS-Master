/**
 * GET  /api/student/course/progress — 读取课程进度
 * PUT  /api/student/course/progress — 更新指定节点进度
 */
import { NextRequest } from "next/server";
import { logger } from "@/server/logger";
import fs from "fs";
import path from "path";

// ============================================================
// 文件存储（与现有模式一致：硬编码 demo 用户）
// ============================================================

const DATA_DIR = path.join(process.cwd(), "data", "course-progress");
const DEMO_USER = "student-demo";

function getProgressFilePath(userId: string): string {
  return path.join(DATA_DIR, `${userId}.json`);
}

function readProgress(userId: string): Record<string, {
  read: boolean;
  challengesCompleted: number;
  totalChallenges: number;
  verified: boolean;
}> {
  try {
    const fp = getProgressFilePath(userId);
    if (!fs.existsSync(fp)) return {};
    return JSON.parse(fs.readFileSync(fp, "utf-8"));
  } catch {
    return {};
  }
}

function writeProgress(
  userId: string,
  data: Record<string, unknown>
): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const fp = getProgressFilePath(userId);
    fs.writeFileSync(fp, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    logger.error("course-progress", "写入进度文件失败", { error: String(err) });
  }
}

// ============================================================
// GET — 读取所有进度
// ============================================================

export async function GET() {
  const progress = readProgress(DEMO_USER);
  return new Response(JSON.stringify({ progress }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
    },
  });
}

// ============================================================
// PUT — 更新指定节点进度
// ============================================================

export async function PUT(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response('{"error":"请求体格式错误，需要有效 JSON"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { nodeId, progress } = body as {
    nodeId?: string;
    progress?: {
      read?: boolean;
      challengesCompleted?: number;
      totalChallenges?: number;
      verified?: boolean;
    };
  };

  if (!nodeId || !progress) {
    return new Response('{"error":"缺少 nodeId 或 progress"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const allProgress = readProgress(DEMO_USER);
  const existing = allProgress[nodeId] || {
    read: false,
    challengesCompleted: 0,
    totalChallenges: 0,
    verified: false,
  };

  // 合并更新
  allProgress[nodeId] = {
    ...existing,
    ...progress,
    totalChallenges: progress.totalChallenges ?? existing.totalChallenges,
  };

  writeProgress(DEMO_USER, allProgress);

  return new Response(JSON.stringify({ ok: true, progress: allProgress[nodeId] }), {
    headers: { "Content-Type": "application/json" },
  });
}
