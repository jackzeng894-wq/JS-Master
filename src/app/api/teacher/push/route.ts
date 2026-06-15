/**
 * POST /api/teacher/push
 *
 * 教师推送补救练习给学生。
 * 调用 Bridge Agent 生成个性化推送包，
 * 存储为 GeneratedResource + LearningRecord。
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { generatePushPackage, type BridgeOutput } from "@/server/agents/bridge";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";
import { Orchestrator } from "@/server/agents/runtime";
import { createAgentFactory } from "@/server/agents/collaborative";
import { getLlmClient } from "@/server/llm/client";
import { logger } from "@/server/logger";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { studentId, nodeId, customMessage } = body as {
      studentId: string;
      nodeId?: string;
      customMessage?: string;
    };

    if (!studentId) {
      return NextResponse.json({ error: "缺少 studentId" }, { status: 400 });
    }

    // 获取学生信息
    const student = await prisma.user.findUnique({
      where: { id: studentId },
      include: { profile: true },
    });

    if (!student || student.role !== "student") {
      return NextResponse.json({ error: "学生不存在" }, { status: 404 });
    }

    const profile = student.profile;
    const knowledgeScores = (profile?.knowledgeScores as Record<string, number>) || {};

    // 提取薄弱点
    const weakPoints: string[] = [];
    for (const [nodeId, score] of Object.entries(knowledgeScores)) {
      if (typeof score === "number" && score < 60) {
        weakPoints.push(nodeId);
      }
    }

    // 获取知识点名称
    const graph = loadKnowledgeGraph();
    let nodeName: string | undefined;
    if (nodeId) {
      nodeName = graph.nodes.find((n) => n.id === nodeId)?.name;
    }

    // 调用 Bridge Agent（双路径：优先协作智能体，失败回退遗留函数）
    let pushPackage: BridgeOutput | null = null;
    try {
      const orch = new Orchestrator(
        `push-${studentId}`,
        createAgentFactory(),
        getLlmClient()
      );
      const bb = orch.getBlackboard();
      // Pre-populate blackboard with data BridgeAgent reads from pipeline steps
      bb.set("analyzer", "weaknesses", weakPoints.length > 0 ? weakPoints : ["scope"]);
      bb.set("profiler", "knowledgeScores", knowledgeScores);
      bb.set("planner", "recommendations", weakPoints.map((wp) => ({
        nodeId: wp, priority: "high", reason: "薄弱点",
      })));

      const result = await orch.spawn("PipelineBridge", {
        studentName: student.name || student.email || "同学",
      });
      if (result.success) {
        pushPackage = bb.namespace("bridge") as unknown as BridgeOutput;
        logger.info("PushAPI", "协作智能体 PipelineBridge 生成成功");
      }
    } catch (e) {
      logger.warn("PushAPI", "协作智能体失败，回退到遗留 Bridge Agent", { error: String(e) });
    }

    // 回退到遗留函数
    if (!pushPackage) {
      pushPackage = await generatePushPackage({
        studentName: student.name || student.email || "同学",
        weakPoints: weakPoints.length > 0 ? weakPoints : ["scope"],
        knowledgeScores,
        nodeName,
        customMessage,
      });
    }

    // 存储 GeneratedResource（资源包 + 练习题合并为一个 resource）
    const resource = await prisma.generatedResource.create({
      data: {
        userId: studentId,
        nodeId: pushPackage.targetNodeId || nodeId || "scope",
        resourceType: "practice",
        content: {
          markdown: pushPackage.resourceContent,
          exercise: pushPackage.exerciseContent,
          personalMessage: pushPackage.personalMessage,
          priority: pushPackage.priority,
          pushedAt: new Date().toISOString(),
          pushedBy: "teacher",
        } as any,
      },
    });

    // 记录 LearningRecord
    await prisma.learningRecord.create({
      data: {
        userId: studentId,
        nodeId: pushPackage.targetNodeId || nodeId || "scope",
        action: "receive_push",
        metadata: {
          resourceId: resource.id,
          priority: pushPackage.priority,
          weakPoints,
          customMessage: customMessage || null,
          pushedAt: new Date().toISOString(),
        } as any,
      },
    });

    return NextResponse.json({
      success: true,
      resourceId: resource.id,
      targetNodeId: pushPackage.targetNodeId,
      priority: pushPackage.priority,
      message: pushPackage.personalMessage,
    });
  } catch (error) {
    logger.error("PushAPI", "推送失败", { error: String(error) });
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "推送失败",
      },
      { status: 500 }
    );
  }
}
