"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Brain, Clock, Send, FileText, Code, Star, Activity } from "lucide-react";
import { EChartsRadar } from "@/components/knowledge/EChartsRadar";
import { ReportGenerator } from "@/components/teacher/ReportGenerator";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface StudentDetail {
  id: string;
  name: string;
  email: string;
  profile: Record<string, unknown>;
  knowledgeScores: Record<string, number | null>;
}

interface TimelineEntry {
  date: string;
  time: string;
  action: string;
  nodeName: string;
  detail: string;
  score: number | null;
}

interface DetailData {
  student: StudentDetail;
  timeline: TimelineEntry[];
  classAvg: Record<string, number>;
}

// 知识点 ID → 中文名映射
const NODE_NAME_MAP: Record<string, string> = {
  variables: "变量",
  operators: "运算符",
  "control-flow": "流程控制",
  "functions-basic": "函数基础",
  "dom-basics": "DOM基础",
  events: "事件处理",
  scope: "作用域",
  closure: "闭包",
  prototype: "原型链",
  "async-basics": "异步基础",
  promise: "Promise",
  "es6-features": "ES6特性",
  modules: "模块化",
  "event-loop": "事件循环",
  "v8-engine": "V8引擎",
  performance: "性能优化",
  "design-patterns": "设计模式",
  typescript: "TypeScript",
};

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [data, setData] = useState<DetailData | null>(null);
  const [projects, setProjects] = useState<Array<Record<string, unknown>>>([]);
  const [previewSessions, setPreviewSessions] = useState<Array<Record<string, unknown>>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (!id) return;
    setIsLoading(true);
    Promise.all([
      fetch(`/api/teacher/student/${id}`).then((r) => r.json()),
      fetch(`/api/student/projects?userId=${id}`).then((r) => r.json()),
      fetch(`/api/student/preview/session?userId=${id}`).then((r) => r.json()),
    ])
      .then(([studentData, projectData, previewData]) => {
        if (studentData.error) throw new Error(studentData.error);
        setData(studentData);
        setProjects(projectData.projects || []);
        setPreviewSessions(previewData.sessions || []);
      })
      .catch((err) => {
        setError(err.message);
        toast.error("加载学生详情失败", { description: err.message });
      })
      .finally(() => setIsLoading(false));
  }, [id]);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-3 gap-6">
          <Card><CardContent className="p-6"><Skeleton className="h-60 w-full" /></CardContent></Card>
          <Card className="col-span-2"><CardContent className="p-6"><Skeleton className="h-60 w-full" /></CardContent></Card>
        </div>
        <Card><CardContent className="p-6"><Skeleton className="h-40 w-full" /></CardContent></Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted-foreground mb-4">{error || "未找到学生数据"}</p>
        <Button variant="outline" onClick={() => router.push("/teacher")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> 返回列表
        </Button>
      </div>
    );
  }

  const { student, timeline, classAvg } = data;
  const profile = student.profile || {};
  const knowledgeScores = student.knowledgeScores || {};
  const level = (profile.knowledgeLevel as string) || "beginner";
  const weakPoints = (profile.weakPoints as string[]) || [];
  const recentInterests = (profile.recentInterests as string[]) || [];
  const avgDailyMinutes =
    Number((profile.learningFrequency as Record<string, unknown> | undefined)?.avgDailyMinutes) || 0;

  const levelLabel = level === "beginner" ? "初级" : level === "intermediate" ? "中级" : "高级";
  const levelBadgeClass =
    level === "beginner" ? "bg-emerald-100 text-emerald-700" :
    level === "intermediate" ? "bg-amber-100 text-amber-700" :
    "bg-red-100 text-red-700";

  // 知识点对比列表（按 knowledgeScores 排列）
  const comparisonNodes = Object.entries(knowledgeScores).slice(0, 12);

  return (
    <div className="p-6 space-y-6">
      {/* 返回 + 报告 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>
            <ArrowLeft className="w-4 h-4 mr-1" />
            返回
          </Button>
          <h1 className="text-2xl font-heading font-bold">{student.name} · 学习详情</h1>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowReport(!showReport)}
          className="gap-1.5"
        >
          <FileText className="w-4 h-4" />
          {showReport ? "收起报告" : "生成报告"}
        </Button>
      </div>

      {/* 报告面板 */}
      {showReport && (
        <div className="h-[500px]">
          <ReportGenerator
            studentId={id}
            studentName={student.name}
            onClose={() => setShowReport(false)}
          />
        </div>
      )}

      <div className="grid grid-cols-3 gap-6">
        {/* 画像卡片 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Brain className="w-5 h-5 text-indigo-500" />
              学习画像
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-xs text-muted-foreground">学习层级</p>
              <Badge className={cn("text-xs mt-1", levelBadgeClass)}>{levelLabel}</Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">日均学习</p>
              <p className="text-sm font-medium flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5" /> {avgDailyMinutes} 分钟
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">薄弱环节</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {weakPoints.length === 0 ? (
                  <span className="text-xs text-muted-foreground">暂无</span>
                ) : (
                  weakPoints.map((wp) => (
                    <Badge key={wp} className="text-xs bg-red-100 text-red-700 border-0">
                      {NODE_NAME_MAP[wp] || wp}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            <Button
              size="sm"
              className="w-full gap-1.5 mt-2"
              onClick={async () => {
                try {
                  const res = await fetch("/api/teacher/push", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      studentId: id,
                      nodeId: weakPoints[0] || undefined,
                    }),
                  });
                  const data = await res.json();
                  if (data.success) {
                    toast.success(`推送成功，目标：${NODE_NAME_MAP[data.targetNodeId] || data.targetNodeId}`);
                  } else {
                    toast.error(data.error || "推送失败");
                  }
                } catch {
                  toast.error("推送请求失败，请重试");
                }
              }}
            >
              <Send className="w-3.5 h-3.5" />
              推送补救练习
            </Button>
          </CardContent>
        </Card>

        {/* 6 维雷达图 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="w-5 h-5 text-violet-500" />
              能力雷达图
            </CardTitle>
          </CardHeader>
          <CardContent>
            <EChartsRadar
              studentScores={{
                syntax: profile.syntax as number ?? 50,
                thinking: profile.thinking as number ?? 50,
                engineering: profile.engineering as number ?? 50,
                breadth: profile.breadth as number ?? 50,
                depth: profile.depth as number ?? 50,
                attitude: profile.attitude as number ?? 50,
              }}
              classAvg={{
                syntax: classAvg["语法基础"] || 50,
                thinking: classAvg["编程思维"] || 50,
                engineering: classAvg["工程素养"] || 50,
                breadth: classAvg["知识面广度"] || 50,
                depth: classAvg["理解深度"] || 50,
                attitude: classAvg["学习态度"] || 50,
              }}
              studentName={student.name}
            />
          </CardContent>
        </Card>

        {/* 知识点对比 */}
        <Card className="col-span-3 mt-0">
          <CardHeader>
            <CardTitle className="text-base">知识点对比（学生 vs 班级均值）</CardTitle>
          </CardHeader>
          <CardContent>
            {comparisonNodes.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">暂无数据</p>
            ) : (
              <div className="space-y-1">
                {comparisonNodes.map(([key, score]) => {
                  const avg = classAvg[key] ?? 0;
                  return (
                    <div key={key} className="flex items-center gap-2 text-xs">
                      <span className="w-20 text-right truncate text-muted-foreground">
                        {NODE_NAME_MAP[key] || key}
                      </span>
                      {/* 学生分数 */}
                      <div className="flex-1 flex items-center gap-0.5">
                        <div className="flex-1 h-3 bg-muted rounded-sm overflow-hidden flex">
                          <div
                            className="h-full bg-indigo-500 rounded-sm transition-all"
                            style={{ width: `${Math.max(score ?? 0, 0)}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-[10px]">{score ?? "-"}</span>
                      </div>
                      {/* 班级均值 */}
                      <div className="flex-1 flex items-center gap-0.5">
                        <div className="flex-1 h-3 bg-muted rounded-sm overflow-hidden flex">
                          <div
                            className="h-full bg-slate-400 rounded-sm transition-all"
                            style={{ width: `${avg}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-[10px] text-muted-foreground">{avg || "-"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-1"><div className="w-3 h-3 bg-indigo-500 rounded-sm" /> 学生</div>
              <div className="flex items-center gap-1"><div className="w-3 h-3 bg-slate-400 rounded-sm" /> 班级均值</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 学习轨迹 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">学习轨迹</CardTitle>
        </CardHeader>
        <CardContent>
          {timeline.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">暂无学习记录</p>
          ) : (
            <div className="relative">
              {timeline.map((item, i) => (
                <div key={i} className="flex items-start gap-4 pb-4 last:pb-0">
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-3 h-3 rounded-full border-2 flex-shrink-0 ${
                        item.score !== null && item.score >= 80
                          ? "bg-emerald-500 border-emerald-500"
                          : item.score !== null && item.score < 50
                          ? "bg-red-400 border-red-400"
                          : "bg-indigo-400 border-indigo-400"
                      }`}
                    />
                    {i < timeline.length - 1 && (
                      <div className="w-0.5 h-8 bg-muted-foreground/20" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium">
                      {item.action}
                      {item.detail && (
                        <span className="text-muted-foreground font-normal ml-1">· {item.detail}</span>
                      )}
                    </p>
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-xs text-muted-foreground">{item.date}</span>
                      <span className="text-xs text-muted-foreground">{item.nodeName}</span>
                      {item.score !== null && (
                        item.score < 50
                          ? <Badge className="text-xs bg-red-100 text-red-700">⚠ {item.score} 分</Badge>
                          : <Badge className="text-xs bg-emerald-100 text-emerald-700">{item.score} 分</Badge>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 预习会话历史 */}
      {previewSessions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" />
              预习历史
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {previewSessions.map((s: any) => (
                <div key={s.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="text-sm font-medium">{s.nodeName}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.tier === "basic" ? "基础层" : s.tier === "challenge" ? "挑战层" : "标准层"} ·{" "}
                      {s.status === "active" ? "进行中" : s.status === "analyzed" ? "已分析" : s.status === "completed" ? "已完成" : s.status}
                    </p>
                  </div>
                  <Badge className={cn(
                    "text-xs",
                    s.status === "analyzed" || s.status === "completed"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-blue-100 text-blue-700"
                  )}>
                    {s.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 项目历史 */}
      {projects.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Code className="w-4 h-4 text-emerald-500" />
              项目历史
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {projects.map((p: any) => {
                const scores = p.teacherScores || p.aiScores;
                const avg = scores
                  ? Math.round((scores.innovation + scores.practicality + scores.completeness + scores.difficulty) / 4)
                  : null;
                return (
                  <div key={p.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex-1">
                      <p className="text-sm font-medium">{p.nodeName} 项目</p>
                      <p className="text-xs text-muted-foreground">
                        {p.status === "in_progress" ? "进行中" :
                         p.status === "submitted" ? "已提交" :
                         p.status === "feedback_done" ? "已完成" : p.status}
                      </p>
                    </div>
                    {avg !== null && (
                      <div className="flex items-center gap-1 mr-4">
                        <Star className="w-4 h-4 text-amber-500" />
                        <span className="text-lg font-bold">{avg}</span>
                      </div>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => router.push(`/teacher/project/${p.id}`)}
                    >
                      查看评分
                    </Button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
