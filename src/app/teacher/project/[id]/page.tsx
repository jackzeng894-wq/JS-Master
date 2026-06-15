"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Code, FileText, MessageSquare } from "lucide-react";
import { ProjectReviewCard } from "@/components/teacher/ProjectReviewCard";
import { cn } from "@/lib/utils";

interface ProjectDetail {
  session: Record<string, unknown> & {
    id: string;
    userId: string;
    nodeId: string;
    status: string;
    guideContent: Record<string, unknown>;
    codeSubmission: Record<string, unknown>;
    markedLines: Array<Record<string, unknown>>;
    reportContent: Record<string, unknown>;
    aiInitialReview: Record<string, unknown> | null;
    teacherReview: Record<string, unknown> | null;
    finalFeedback: string | null;
    startedAt: string;
    submittedAt: string | null;
  };
  student: { id: string; name: string } | null;
  node: { id: string; name: string; level: string; category: string } | null;
  previewData: { aiAnalysis: Record<string, unknown> | null; teacherOverride: Record<string, unknown> | null } | null;
}

export default function TeacherProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [data, setData] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"report" | "code" | "marked">("report");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/teacher/projects/${params.id}`);
        if (res.ok) setData(await res.json());
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [params.id]);

  if (loading) {
    return (
      <div className="p-6 space-y-4 max-w-5xl mx-auto">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted-foreground">项目不存在</p>
      </div>
    );
  }

  const session = data.session;
  const statusLabels: Record<string, string> = {
    in_progress: "进行中",
    submitted: "已提交",
    reviewed: "已分析",
    feedback_done: "已完成",
  };

  return (
    <div className="p-6 space-y-4 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          返回
        </Button>
        <div>
          <h1 className="text-xl font-heading font-bold">
            {data.student?.name || session.userId} — {data.node?.name || session.nodeId} 项目
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.node?.category} · {data.node?.level}
            {session.submittedAt &&
              ` · 提交于 ${new Date(session.submittedAt as string).toLocaleDateString("zh-CN")}`}
          </p>
        </div>
        <Badge className={cn("ml-auto text-xs", "bg-indigo-100 text-indigo-700")}>
          {statusLabels[session.status] || session.status}
        </Badge>
      </div>

      {/* 学生提交内容 */}
      <div className="flex gap-1 bg-muted rounded-lg p-1 w-fit">
        {([
          { key: "report", icon: FileText, label: "项目报告" },
          { key: "code", icon: Code, label: "提交代码" },
          { key: "marked", icon: MessageSquare, label: `代码标注 (${(session.markedLines || []).length})` },
        ] as const).map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1",
              tab === item.key
                ? "bg-white text-foreground shadow-sm"
                : "text-muted-foreground"
            )}
          >
            <item.icon className="w-3 h-3" />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "report" && (
        <Card>
          <CardContent className="py-4">
            <div className="space-y-4">
              {["approach", "keyCode", "result", "summary"].map((field) => {
                const labels: Record<string, string> = {
                  approach: "一、实现思路",
                  keyCode: "二、关键代码",
                  result: "三、运行结果",
                  summary: "四、总结收获",
                };
                const content = (session.reportContent as any)?.[field] || "";
                return (
                  <div key={field}>
                    <h3 className="text-sm font-medium mb-2">{labels[field]}</h3>
                    {field === "keyCode" ? (
                      <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs font-mono whitespace-pre-wrap">
                        {content || "（未填写）"}
                      </pre>
                    ) : (
                      <p className="text-sm whitespace-pre-wrap bg-muted/50 rounded-lg p-3">
                        {content || "（未填写）"}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "code" && (
        <Card>
          <CardContent className="py-4">
            {session.codeSubmission ? (
              <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs font-mono whitespace-pre-wrap overflow-auto max-h-96">
                {String((session.codeSubmission as any)?.onlineCode || "// 无代码")}
              </pre>
            ) : (
              <p className="text-sm text-muted-foreground">无代码提交</p>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "marked" && (
        <Card>
          <CardContent className="py-4">
            {(session.markedLines || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">无代码标注</p>
            ) : (
              <div className="space-y-2">
                {(session.markedLines as Array<Record<string, unknown>>).map((m, i) => (
                  <div key={i} className="border rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge className="text-[10px] bg-red-100 text-red-700">
                        第 {String(m.line !== undefined ? (m.line as number) + 1 : "?")} 行
                      </Badge>
                      {m.resolved ? (
                        <Badge className="text-[10px] bg-emerald-100 text-emerald-700">
                          已解决
                        </Badge>
                      ) : null}
                    </div>
                    <code className="text-xs bg-muted px-2 py-1 rounded block mb-1">
                      {String(m.snippet || "")}
                    </code>
                    <p className="text-xs text-muted-foreground">
                      原因：{String(m.reason || "未说明")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 评价面板 */}
      {session.status !== "in_progress" && (
        <ProjectReviewCard
          projectId={params.id as string}
          aiReview={session.aiInitialReview as any}
          existingReview={session.teacherReview as any}
          existingFeedback={session.finalFeedback}
          studentName={data.student?.name}
        />
      )}
    </div>
  );
}
