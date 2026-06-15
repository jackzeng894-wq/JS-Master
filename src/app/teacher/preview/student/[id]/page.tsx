"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRouter, useParams } from "next/navigation";
import { ArrowLeft, MessageSquare, Brain, FileText, CheckCircle2, Edit3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface PreviewDetail {
  session: {
    id: string;
    userId: string;
    nodeId: string;
    tier: string;
    status: string;
    startedAt: string;
    completedAt: string | null;
  };
  student: {
    id: string;
    name: string;
    email: string | null;
  };
  node: {
    id: string;
    name: string;
    level: string;
    category: string;
  } | null;
  rawData: {
    chatMessages: Array<{ role: string; content: string }>;
    quizAnswers: Array<{ questionIndex: number; answer: string; correct: boolean }>;
    summary: string;
  };
  aiAnalysis: {
    masteryEstimate: number;
    strengths: string[];
    weaknesses: string[];
    profileUpdate: Record<string, number>;
    struggleTopics: string[];
    recommendedReview: string[];
    textSummary: string;
  } | null;
  teacherOverride: Record<string, unknown> | null;
}

export default function StudentPreviewDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.id as string;
  const [data, setData] = useState<PreviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"raw" | "analysis">("raw");
  const [overrideNote, setOverrideNote] = useState("");
  const [overrideMastery, setOverrideMastery] = useState<number | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/teacher/preview/student/${sessionId}`);
        if (!res.ok) throw new Error("加载失败");
        const d = await res.json();
        setData(d);
        if (d.aiAnalysis?.masteryEstimate) {
          setOverrideMastery(d.aiAnalysis.masteryEstimate);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId]);

  const handleOverride = async () => {
    try {
      const res = await fetch(`/api/teacher/preview/student/${sessionId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherOverride: {
            masteryEstimate: overrideMastery,
            note: overrideNote,
            timestamp: new Date().toISOString(),
          },
        }),
      });
      if (res.ok) {
        toast.success("评语已保存");
      }
    } catch {
      toast.error("保存失败");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted-foreground">预习会话不存在</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => router.back()}>
          返回
        </Button>
      </div>
    );
  }

  const analysis = data.aiAnalysis;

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
            {data.student.name} — {data.node?.name || data.session.nodeId} 预习详情
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.node?.category} ·{" "}
            {data.node?.level === "beginner" ? "初级" : data.node?.level === "intermediate" ? "中级" : "高级"} ·{" "}
            层次：{data.session.tier === "basic" ? "基础层" : data.session.tier === "challenge" ? "挑战层" : "标准层"}
          </p>
        </div>
        <Badge className={cn(
          "ml-auto text-xs",
          data.session.status === "analyzed" ? "bg-emerald-100 text-emerald-700" :
          data.session.status === "submitted" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
        )}>
          {data.session.status}
        </Badge>
      </div>

      {/* 掌握度概览 */}
      {analysis && (
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="py-4 text-center">
              <p className="text-3xl font-bold text-indigo-600">{analysis.masteryEstimate}%</p>
              <p className="text-xs text-muted-foreground">AI 掌握度估计</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <p className="text-sm font-medium mb-2">强项</p>
              <div className="flex flex-wrap gap-1">
                {analysis.strengths.map((s) => (
                  <Badge key={s} className="text-[10px] bg-emerald-100 text-emerald-700">{s}</Badge>
                ))}
                {analysis.strengths.length === 0 && <span className="text-xs text-muted-foreground">暂无</span>}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <p className="text-sm font-medium mb-2">薄弱点</p>
              <div className="flex flex-wrap gap-1">
                {analysis.weaknesses.map((w) => (
                  <Badge key={w} className="text-[10px] bg-red-100 text-red-700">{w}</Badge>
                ))}
                {analysis.weaknesses.length === 0 && <span className="text-xs text-muted-foreground">暂无</span>}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab：原始数据 / AI分析 */}
      <div className="flex gap-1 bg-muted rounded-lg p-1 w-fit">
        <button
          onClick={() => setActiveTab("raw")}
          className={cn(
            "px-4 py-1.5 rounded-md text-xs font-medium transition-colors",
            activeTab === "raw" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground"
          )}
        >
          <MessageSquare className="w-3.5 h-3.5 inline mr-1" />
          原始数据
        </button>
        <button
          onClick={() => setActiveTab("analysis")}
          className={cn(
            "px-4 py-1.5 rounded-md text-xs font-medium transition-colors",
            activeTab === "analysis" ? "bg-white text-foreground shadow-sm" : "text-muted-foreground"
          )}
        >
          <Brain className="w-3.5 h-3.5 inline mr-1" />
          AI 分析
        </button>
      </div>

      {activeTab === "raw" && (
        <div className="space-y-4">
          {/* 对话记录 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                对话记录 ({data.rawData.chatMessages.length} 条)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="max-h-80">
                {data.rawData.chatMessages.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">无对话记录</p>
                ) : (
                  <div className="space-y-2">
                    {data.rawData.chatMessages.map((msg, i) => (
                      <div
                        key={i}
                        className={cn(
                          "rounded-lg px-3 py-2 text-sm max-w-[80%]",
                          msg.role === "user"
                            ? "bg-indigo-50 text-indigo-900 ml-auto"
                            : "bg-muted"
                        )}
                      >
                        {msg.content}
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>

          {/* 学生总结 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="w-4 h-4" />
                学生总结
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.rawData.summary ? (
                <p className="text-sm whitespace-pre-wrap">{data.rawData.summary}</p>
              ) : (
                <p className="text-sm text-muted-foreground">暂无总结</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "analysis" && analysis && (
        <div className="space-y-4">
          {/* AI 评语 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Brain className="w-4 h-4" />
                AI 综合评价
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed">{analysis.textSummary}</p>
            </CardContent>
          </Card>

          {/* 6 维增量 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">学情增量（6维）</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                {Object.entries(analysis.profileUpdate).map(([key, value]) => (
                  <div key={key} className="border rounded-lg p-3 text-center">
                    <div className="text-xs text-muted-foreground mb-1">{key}</div>
                    <div className={cn(
                      "text-lg font-bold",
                      value > 0 ? "text-emerald-600" : value < 0 ? "text-red-600" : "text-muted-foreground"
                    )}>
                      {value > 0 ? "+" : ""}{value}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 挣扎主题 */}
          {analysis.struggleTopics.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">反复困难主题</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {analysis.struggleTopics.map((t) => (
                    <Badge key={t} className="bg-red-100 text-red-700">{t}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* 建议回顾 */}
          {analysis.recommendedReview.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">建议回顾知识点</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {analysis.recommendedReview.map((r) => (
                    <Badge key={r} variant="outline">{r}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 教师覆盖 */}
      <Card className="border-amber-200 bg-amber-50">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Edit3 className="w-4 h-4" />
            教师评语覆盖
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-4">
            <label className="text-sm">掌握度调整：</label>
            <input
              type="range"
              min={0}
              max={100}
              value={overrideMastery ?? (analysis?.masteryEstimate ?? 50)}
              onChange={(e) => setOverrideMastery(Number(e.target.value))}
              className="flex-1"
            />
            <span className="text-sm font-bold w-10">{overrideMastery ?? "—"}</span>
          </div>
          <div>
            <label className="text-sm block mb-1">教师评语：</label>
            <textarea
              value={overrideNote}
              onChange={(e) => setOverrideNote(e.target.value)}
              placeholder="输入教师评语..."
              rows={3}
              className="w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>
          <Button size="sm" onClick={handleOverride} className="gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            保存评语
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
