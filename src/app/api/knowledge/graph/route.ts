/**
 * GET /api/knowledge/graph
 *
 * 返回 JS 知识图谱数据（含学生掌握度着色、锁定状态、推荐标记）
 */

import { NextRequest } from "next/server";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { loadClassSettings } from "@/server/settings/class-settings";
import { getStudentKnowledgeScores } from "@/server/data/profiles";
import { getNodeInfo } from "@/server/data/knowledge";
import { logger } from "@/server/logger";

export async function GET(req: NextRequest) {
  try {
    const graph = loadKnowledgeGraph();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "student-demo";

    const scores = await getStudentKnowledgeScores(userId);

    // 班级设置（进度、发布）
    const settings = loadClassSettings();
    const progressNodeId = settings.currentKnowledgeNodeId;
    const progressNodeInfo = getNodeInfo(progressNodeId);
    const progressNode = graph.nodes.find((n) => n.id === progressNodeId);
    const progressOrder = progressNode?.orderIndex ?? 0;

    // 丰富节点数据
    const nodes = graph.nodes.map((node) => {
      const score = scores[node.id] ?? null;

      // 锁定判定：orderIndex > 进度节点 orderIndex（未讲到的节点）
      const isLocked = node.orderIndex > progressOrder;

      // 推荐判定：前置全掌握 + 自身未掌握 + orderIndex ≤ 进度
      const prereqsReady = node.prerequisites.every(
        (p) => (scores[p] ?? 0) >= 60
      );
      const isRecommended =
        prereqsReady && (score === null || score < 60) && node.orderIndex <= progressOrder;

      // 是否已掌握
      const isMastered = score !== null && score >= 60;

      return {
        ...node,
        score,
        isLocked,
        isRecommended,
        isMastered,
        isCurrentProgress: node.id === progressNodeId,
        isPublished: node.id === settings.publishedPreviewId,
      };
    });

    // edges 从 prerequisites 自动生成
    const edges = graph.edges.map((e) => ({
      ...e,
      isLocked:
        nodes.find((n) => n.id === e.to)?.isLocked || false,
    }));

    return Response.json(
      {
        nodes,
        edges,
        settings: {
          currentKnowledgeNodeId: settings.currentKnowledgeNodeId,
          publishedPreviewId: settings.publishedPreviewId,
          progressNodeName: progressNodeInfo.name,
        },
      },
      {
        // 🆕 图谱数据可缓存 5 分钟（18 节点结构不变，只 scores 变化）
        headers: { "Cache-Control": "public, max-age=300" },
      },
    );
  } catch (error) {
    logger.error("KnowledgeGraph", "获取知识图谱失败", { error: String(error) });
    // 降级：返回不带分数的图谱
    const graph = loadKnowledgeGraph();
    const nodes = graph.nodes.map((n) => ({
      ...n,
      score: null,
      isLocked: false,
      isRecommended: false,
      isMastered: false,
      isCurrentProgress: false,
      isPublished: false,
    }));
    return Response.json({ nodes, edges: graph.edges, settings: { currentKnowledgeNodeId: "", publishedPreviewId: null, progressNodeName: "" } });
  }
}
