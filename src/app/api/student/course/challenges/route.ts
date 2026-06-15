/**
 * GET /api/student/course/challenges?nodeId=variables
 *
 * 返回指定知识点的编码挑战题目
 */
import { NextRequest } from "next/server";
import fs from "fs";
import path from "path";

const CHALLENGES_PATH = path.join(process.cwd(), "data", "course-challenges.json");

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const nodeId = searchParams.get("nodeId");

  if (!nodeId) {
    return new Response('{"error":"缺少 nodeId 参数"}', {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    if (!fs.existsSync(CHALLENGES_PATH)) {
      return new Response('{"challenges":[]}', {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const data = JSON.parse(fs.readFileSync(CHALLENGES_PATH, "utf-8"));
    const challenges = data[nodeId] || [];

    return new Response(JSON.stringify({ challenges }), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    return new Response('{"challenges":[],"error":"加载失败"}', {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
