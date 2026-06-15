/**
 * POST /api/teacher/report
 *
 * SSE 流式生成学习报告。
 * 实时推送每个章节，前端边生成边显示。
 */

import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { generateReport } from "@/server/agents/report-writer";
import { sendSSE } from "@/lib/api";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "请求体格式错误，需要有效 JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const { studentId, reportType = "individual" } = body as {
    studentId?: string;
    reportType?: "individual" | "class";
  };

  if (!studentId && reportType !== "class") {
    return new Response(JSON.stringify({ error: "缺少 studentId" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const stream = new ReadableStream({
    async start(controller) {
      try {
        sendSSE(controller, JSON.stringify({ type: "report_start" }));

        if (reportType === "individual" && studentId) {
          // === 个人报告 ===
          const student = await prisma.user.findUnique({
            where: { id: studentId },
            include: { profile: true },
          });

          if (!student || student.role !== "student") {
            sendSSE(controller, JSON.stringify({ type: "error", message: "学生不存在" }));
            controller.close();
            return;
          }

          const profile = student.profile;
          const knowledgeScores =
            (profile?.knowledgeScores as Record<string, number>) || {};
          const profileData =
            (profile?.profileData as Record<string, unknown>) || {};

          // 获取学习记录
          const records = await prisma.learningRecord.findMany({
            where: { userId: studentId },
            orderBy: { createdAt: "desc" },
            take: 50,
          });

          // 班级均值
          const allStudents = await prisma.studentProfile.findMany();
          const classAvg: Record<string, number> = {};
          for (const sp of allStudents) {
            const scores = (sp.knowledgeScores as Record<string, number>) || {};
            for (const [k, v] of Object.entries(scores)) {
              if (typeof v === "number") {
                if (!classAvg[k]) classAvg[k] = 0;
                classAvg[k] += v;
              }
            }
          }
          for (const k of Object.keys(classAvg)) {
            classAvg[k] = Math.round(classAvg[k] / allStudents.length);
          }

          const graph = loadKnowledgeGraph();
          const currentNodeName =
            graph.nodes.find((n) => n.id === profileData.currentNodeId)?.name;

          let report: { title: string; sections: Array<{ heading: string; body: string }>; generatedAt: string };
          try {
            report = await generateReport({
              type: "individual",
              studentName: student.name || student.email || "同学",
              knowledgeScores,
              profile: {
                knowledgeLevel: profileData.knowledgeLevel || "beginner",
                completedCount: Object.values(knowledgeScores).filter(
                  (v) => v !== null && (v as number) >= 60
                ).length,
                totalCount: 18,
                currentNodeName,
              },
              learningRecords: records.map((r) => ({
                action: String(r.action),
                nodeId: r.nodeId || "",
                createdAt: r.createdAt.toISOString(),
              })),
              classAvg,
            });
          } catch (e) {
            console.error("[Report API] 个人报告生成失败:", e);
            report = {
              title: "报告生成失败",
              sections: [
                { heading: "提示", body: "AI 报告生成暂时不可用，请稍后重试。您可以在下方教师评语区手动撰写报告内容。" },
              ],
              generatedAt: new Date().toISOString(),
            };
          }

          // 流式推送各章节
          for (let i = 0; i < report.sections.length; i++) {
            sendSSE(
              controller,
              JSON.stringify({
                type: "section_progress",
                section: i + 1,
                total: report.sections.length,
              })
            );
            sendSSE(
              controller,
              JSON.stringify({
                type: "section_complete",
                ...report.sections[i],
              })
            );
          }

          sendSSE(
            controller,
            JSON.stringify({
              type: "report_complete",
              title: report.title,
              generatedAt: report.generatedAt,
            })
          );
        } else {
          // === 班级报告 ===
          const allUsers = await prisma.user.findMany({
            where: { role: "student" },
            include: { profile: true },
          });

          const studentsData = allUsers.map((u) => {
            const ks = (u.profile?.knowledgeScores as Record<string, number>) || {};
            const pd = (u.profile?.profileData as Record<string, unknown>) || {};
            const completed = Object.values(ks).filter(
              (v) => v !== null && (v as number) >= 60
            ).length;
            const weak: string[] = [];
            for (const [k, v] of Object.entries(ks)) {
              if (typeof v === "number" && v < 60) weak.push(k);
            }
            return {
              name: u.name || u.email || "未知",
              level: (pd.knowledgeLevel as string) || "beginner",
              completedCount: completed,
              totalCount: 18,
              weakPoints: weak,
            };
          });

          let report: { title: string; sections: Array<{ heading: string; body: string }>; generatedAt: string };
          try {
            report = await generateReport({
              type: "class",
              students: studentsData,
            });
          } catch (e) {
            console.error("[Report API] 班级报告生成失败:", e);
            report = {
              title: "报告生成失败",
              sections: [
                { heading: "提示", body: "AI 报告生成暂时不可用，请稍后重试。您可以在下方教师评语区手动撰写报告内容。" },
              ],
              generatedAt: new Date().toISOString(),
            };
          }

          for (let i = 0; i < report.sections.length; i++) {
            sendSSE(
              controller,
              JSON.stringify({
                type: "section_progress",
                section: i + 1,
                total: report.sections.length,
              })
            );
            sendSSE(
              controller,
              JSON.stringify({
                type: "section_complete",
                ...report.sections[i],
              })
            );
          }

          sendSSE(
            controller,
            JSON.stringify({
              type: "report_complete",
              title: report.title,
              generatedAt: report.generatedAt,
            })
          );
        }
      } catch (error) {
        sendSSE(
          controller,
          JSON.stringify({
            type: "error",
            message: error instanceof Error ? error.message : "报告生成失败",
          })
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
