"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useTeacherStore } from "@/stores/teacherStore";
import { useRouter } from "next/navigation";
import {
  Users,
  TrendingUp,
  BookOpen,
  AlertTriangle,
  Eye,
  Send,
  Settings,
  Sparkles,
  FileText,
  Star,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PreviewPanel } from "@/components/teacher/PreviewPanel";
import { PreviewOverviewCard } from "@/components/teacher/PreviewOverviewCard";
import { EChartsHeatmap } from "@/components/teacher/EChartsHeatmap";

export default function TeacherPage() {
  const stats = useTeacherStore((s) => s.stats);
  const students = useTeacherStore((s) => s.students);
  const heatmapData = useTeacherStore((s) => s.heatmapData);
  const isLoading = useTeacherStore((s) => s.isLoading);
  const error = useTeacherStore((s) => s.error);
  const fetchAll = useTeacherStore((s) => s.fetchAll);
  const classSettings = useTeacherStore((s) => s.classSettings);
  const previewOverview = useTeacherStore((s) => s.previewOverview);
  const fetchSettings = useTeacherStore((s) => s.fetchSettings);
  const updateSettings = useTeacherStore((s) => s.updateSettings);
  const publishPreview = useTeacherStore((s) => s.publishPreview);
  const fetchPreviewOverview = useTeacherStore((s) => s.fetchPreviewOverview);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<"dashboard" | "preview" | "projects">("dashboard");
  const [knowledgeNodes, setKnowledgeNodes] = useState<Array<{ id: string; name: string; level: string }>>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("");
  const [projectOverview, setProjectOverview] = useState<{
    stats: { total: number; submitted: number; reviewed: number; feedbackDone: number; avgScore: number };
    students: Array<{ id: string; userId: string; nodeId: string; status: string; aiScores: Record<string, number> | null; teacherScores: Record<string, number> | null; submittedAt: string | null }>;
  } | null>(null);
  // 🆕 推送确认状态
  const [pushTarget, setPushTarget] = useState<{ id: string; name: string } | null>(null);
  const [isPushing, setIsPushing] = useState(false);

  // 首次加载
  useEffect(() => {
    if (students.length === 0 && heatmapData.length === 0) {
      fetchAll();
    }
    fetchSettings();
    // 加载知识点列表供选择
    fetch("/api/knowledge/graph")
      .then((r) => r.json())
      .then((d) => {
        setKnowledgeNodes(d.nodes || []);
        if (d.settings) {
          setSelectedNodeId(d.settings.currentKnowledgeNodeId || "");
        }
      })
      .catch(() => {});
  }, []);

  // 错误提示
  useEffect(() => {
    if (error) {
      toast.error("数据加载失败", { description: error });
    }
  }, [error]);

  // 加载预习总览
  useEffect(() => {
    if (activeTab === "preview" && classSettings.publishedPreviewId) {
      fetchPreviewOverview(classSettings.publishedPreviewId);
    }
  }, [activeTab, classSettings.publishedPreviewId]);

  // 加载项目总览
  const fetchProjectOverview = async () => {
    try {
      const res = await fetch("/api/teacher/projects/overview");
      if (res.ok) setProjectOverview(await res.json());
    } catch (e) { console.error(e); }
  };
  useEffect(() => {
    if (activeTab === "projects") fetchProjectOverview();
  }, [activeTab]);

  // 🆕 推送处理
  const handlePush = async () => {
    if (!pushTarget || isPushing) return;
    setIsPushing(true);
    try {
      const res = await fetch("/api/teacher/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: pushTarget.id }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`已推送至 ${pushTarget.name}`, {
          description: `优先级：${data.priority === "urgent" ? "紧急" : data.priority === "normal" ? "常规" : "建议"}`,
        });
      } else {
        toast.error(data.error || "推送失败");
      }
    } catch {
      toast.error("推送请求失败，请重试");
    } finally {
      setIsPushing(false);
      setPushTarget(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "danger": return <Badge className="bg-red-100 text-red-700 text-xs">预警</Badge>;
      case "warning": return <Badge className="bg-amber-100 text-amber-700 text-xs">关注</Badge>;
      default: return <Badge className="bg-emerald-100 text-emerald-700 text-xs">正常</Badge>;
    }
  };

  const getLevelBadge = (level: string) => {
    const classes =
      level === "beginner" ? "bg-emerald-100 text-emerald-700" :
      level === "intermediate" ? "bg-amber-100 text-amber-700" :
      "bg-red-100 text-red-700";
    const label = level === "beginner" ? "初级" : level === "intermediate" ? "中级" : "高级";
    return <Badge className={cn("text-xs", classes)}>{label}</Badge>;
  };

  const warningStudents = students.filter((s) => s.status !== "active");

  if (isLoading && students.length === 0) {
    return (
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-heading font-bold">教师工作台</h1>
          <p className="text-muted-foreground text-sm mt-1">班级学情概览</p>
        </div>
        <div className="grid grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <Skeleton className="h-16 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Card><CardContent className="p-6"><Skeleton className="h-40 w-full" /></CardContent></Card>
          <Card><CardContent className="p-6"><Skeleton className="h-40 w-full" /></CardContent></Card>
        </div>
        <Card><CardContent className="p-6"><Skeleton className="h-60 w-full" /></CardContent></Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold">教师工作台</h1>
          <p className="text-muted-foreground text-sm mt-1">班级学情概览</p>
        </div>
        {/* Tab 切换 */}
        <div className="flex gap-1 bg-muted rounded-lg p-1">
          <button
            onClick={() => setActiveTab("dashboard")}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-colors",
              activeTab === "dashboard"
                ? "bg-white text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Settings className="w-4 h-4 inline mr-1.5" />
            仪表盘
          </button>
          <button
            onClick={() => setActiveTab("preview")}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-colors",
              activeTab === "preview"
                ? "bg-white text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Sparkles className="w-4 h-4 inline mr-1.5" />
            预习管理
          </button>
          <button
            onClick={() => setActiveTab("projects")}
            className={cn(
              "px-4 py-2 rounded-md text-sm font-medium transition-colors",
              activeTab === "projects"
                ? "bg-white text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Star className="w-4 h-4 inline mr-1.5" />
            项目评价
          </button>
        </div>
      </div>

      {activeTab === "dashboard" && (
        <div className="space-y-6">
      {/* 统计卡片 */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center">
              <Users className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <p className="text-2xl font-heading font-bold">{stats.totalStudents}</p>
              <p className="text-xs text-muted-foreground">学生总数</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <p className="text-2xl font-heading font-bold">{stats.activeStudents}</p>
              <p className="text-xs text-muted-foreground">活跃学生</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-violet-100 flex items-center justify-center">
              <BookOpen className="w-6 h-6 text-violet-600" />
            </div>
            <div>
              <p className="text-2xl font-heading font-bold">{stats.totalResources}</p>
              <p className="text-xs text-muted-foreground">生成资源</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <p className="text-2xl font-heading font-bold text-red-600">{stats.warningCount}</p>
              <p className="text-xs text-muted-foreground">预警学生</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 热力图 + 预警 */}
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">班级知识热力图</CardTitle>
          </CardHeader>
          <CardContent>
            {heatmapData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">暂无数据</p>
            ) : (
              <EChartsHeatmap data={heatmapData} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              预警学生
              {warningStudents.length > 0 && (
                <span className="ml-2 text-red-500 text-sm">({warningStudents.length})</span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {warningStudents.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">暂无预警学生 🎉</p>
            ) : (
              warningStudents.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-muted transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-sm font-medium text-indigo-700">
                      {s.name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        薄弱: {s.weakPoints.join("、") || "无"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusBadge(s.status)}
                    <Button variant="ghost" size="icon" onClick={() => router.push(`/teacher/student/${s.id}`)}>
                      <Eye className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 学生列表 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">学生列表</CardTitle>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">暂无学生数据</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 font-medium text-muted-foreground">姓名</th>
                    <th className="text-left py-2 px-3 font-medium text-muted-foreground">层级</th>
                    <th className="text-left py-2 px-3 font-medium text-muted-foreground">进度</th>
                    <th className="text-left py-2 px-3 font-medium text-muted-foreground">最后活跃</th>
                    <th className="text-left py-2 px-3 font-medium text-muted-foreground">状态</th>
                    <th className="text-right py-2 px-3 font-medium text-muted-foreground">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id} className="border-b border-border/50 hover:bg-muted/50 transition-colors">
                      <td className="py-2.5 px-3 font-medium">{s.name}</td>
                      <td className="py-2.5 px-3">{getLevelBadge(s.level)}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${s.progress}%` }} />
                          </div>
                          <span className="text-xs text-muted-foreground">{s.progress}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">{s.lastActive}</td>
                      <td className="py-2.5 px-3">{getStatusBadge(s.status)}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => router.push(`/teacher/student/${s.id}`)}>
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            详情
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPushTarget({ id: s.id, name: s.name })}
                          >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            推送
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
        </div>
      )}

      {/* ============================================================ */}
      {/* 预习管理 Tab */}
      {/* ============================================================ */}
      {activeTab === "preview" && (
        <div className="space-y-6">
          {/* 进度设置 + 节点选择 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-500" />
                教学进度设置
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <label className="text-sm font-medium mb-2 block">
                    当前教学知识点
                  </label>
                  <select
                    value={selectedNodeId || classSettings.currentKnowledgeNodeId}
                    onChange={(e) => {
                      const newId = e.target.value;
                      setSelectedNodeId(newId);
                      updateSettings(newId);
                    }}
                    className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {knowledgeNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.level === "beginner" ? "初级" : n.level === "intermediate" ? "中级" : "高级"})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-sm text-muted-foreground pt-6">
                  当前：<strong>{classSettings.currentKnowledgeNodeId}</strong>
                  {classSettings.publishedPreviewId && (
                    <Badge className="ml-2 bg-indigo-100 text-indigo-700 text-xs">
                      已发布预习
                    </Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 生成 + 预览 + 发布 */}
          <PreviewPanel
            nodeId={classSettings.currentKnowledgeNodeId}
            nodeName={
              knowledgeNodes.find((n) => n.id === classSettings.currentKnowledgeNodeId)?.name || ""
            }
            isPublished={classSettings.publishedPreviewId === classSettings.currentKnowledgeNodeId}
            onPublish={() => {
              publishPreview(classSettings.currentKnowledgeNodeId);
              toast.success("预习已发布，学生端可查看");
            }}
          />

          {/* 预习总览数据（仅在已发布时显示） */}
          {classSettings.publishedPreviewId && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-semibold text-lg">预习提交总览</h2>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => fetchPreviewOverview(classSettings.publishedPreviewId!)}
                >
                  刷新数据
                </Button>
              </div>
              <PreviewOverviewCard data={previewOverview} isLoading={false} />

              {/* 学生列表 */}
              {previewOverview && previewOverview.students && previewOverview.students.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">学生预习情况</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="text-left py-2 px-3 font-medium text-muted-foreground">学生</th>
                            <th className="text-left py-2 px-3 font-medium text-muted-foreground">知识点</th>
                            <th className="text-left py-2 px-3 font-medium text-muted-foreground">层次</th>
                            <th className="text-left py-2 px-3 font-medium text-muted-foreground">状态</th>
                            <th className="text-left py-2 px-3 font-medium text-muted-foreground">掌握度</th>
                            <th className="text-right py-2 px-3 font-medium text-muted-foreground">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewOverview.students.map((s) => (
                            <tr key={s.sessionId} className="border-b border-border/50 hover:bg-muted/50 transition-colors">
                              <td className="py-2.5 px-3 font-medium">{(s as any).userName || s.userId}</td>
                              <td className="py-2.5 px-3 text-muted-foreground">{s.nodeId}</td>
                              <td className="py-2.5 px-3">
                                <Badge className={cn(
                                  "text-xs",
                                  s.tier === "basic" ? "bg-emerald-100 text-emerald-700" :
                                  s.tier === "challenge" ? "bg-red-100 text-red-700" :
                                  "bg-amber-100 text-amber-700"
                                )}>
                                  {s.tier === "basic" ? "基础" : s.tier === "challenge" ? "挑战" : "标准"}
                                </Badge>
                              </td>
                              <td className="py-2.5 px-3">
                                {s.status === "active" && <Badge className="bg-blue-100 text-blue-700 text-xs">进行中</Badge>}
                                {s.status === "submitted" && <Badge className="bg-amber-100 text-amber-700 text-xs">已提交</Badge>}
                                {s.status === "analyzed" && <Badge className="bg-emerald-100 text-emerald-700 text-xs">已分析</Badge>}
                                {s.status === "completed" && <Badge className="bg-indigo-100 text-indigo-700 text-xs">已完成</Badge>}
                              </td>
                              <td className="py-2.5 px-3">
                                {s.masteryEstimate !== null ? `${s.masteryEstimate}%` : "—"}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => router.push(`/teacher/preview/student/${s.sessionId}`)}
                                >
                                  <Eye className="w-3.5 h-3.5 mr-1" />
                                  详情
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 项目评价 Tab */}
      {/* ============================================================ */}
      {activeTab === "projects" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-semibold text-lg">班级项目总览</h2>
            <Button size="sm" variant="outline" onClick={fetchProjectOverview}>
              刷新数据
            </Button>
          </div>

          {projectOverview && (
            <>
              {/* 统计卡片 */}
              <div className="grid grid-cols-5 gap-4">
                {([
                  { label: "项目总数", value: projectOverview.stats.total, color: "bg-blue-50 text-blue-600" },
                  { label: "已提交", value: projectOverview.stats.submitted, color: "bg-amber-50 text-amber-600" },
                  { label: "已分析", value: projectOverview.stats.reviewed, color: "bg-indigo-50 text-indigo-600" },
                  { label: "已反馈", value: projectOverview.stats.feedbackDone, color: "bg-emerald-50 text-emerald-600" },
                  { label: "平均分", value: `${projectOverview.stats.avgScore}%`, color: "bg-violet-50 text-violet-600" },
                ]).map((card) => (
                  <Card key={card.label}>
                    <CardContent className="py-4 text-center">
                      <p className="text-2xl font-bold">{card.value}</p>
                      <p className="text-xs text-muted-foreground">{card.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* 学生项目列表 */}
              {projectOverview.students.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">学生项目</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2 px-3">学生</th>
                          <th className="text-left py-2 px-3">知识点</th>
                          <th className="text-left py-2 px-3">状态</th>
                          <th className="text-left py-2 px-3">AI 评分</th>
                          <th className="text-left py-2 px-3">教师评分</th>
                          <th className="text-right py-2 px-3">操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {projectOverview.students.map((s) => {
                          const avgAi =
                            s.aiScores
                              ? Math.round(
                                  (s.aiScores.innovation + s.aiScores.practicality +
                                    s.aiScores.completeness + s.aiScores.difficulty) / 4
                                )
                              : null;
                          const avgTeacher =
                            s.teacherScores
                              ? Math.round(
                                  (s.teacherScores.innovation + s.teacherScores.practicality +
                                    s.teacherScores.completeness + s.teacherScores.difficulty) / 4
                                )
                              : null;
                          return (
                            <tr key={s.id} className="border-b border-border/50 hover:bg-muted/50">
                              <td className="py-2.5 px-3 font-medium">{(s as any).userName || s.userId}</td>
                              <td className="py-2.5 px-3 text-muted-foreground">{s.nodeId}</td>
                              <td className="py-2.5 px-3">
                                {s.status === "in_progress" && <Badge className="bg-blue-100 text-blue-700 text-xs">进行中</Badge>}
                                {s.status === "submitted" && <Badge className="bg-amber-100 text-amber-700 text-xs">已提交</Badge>}
                                {s.status === "reviewed" && <Badge className="bg-indigo-100 text-indigo-700 text-xs">已分析</Badge>}
                                {s.status === "feedback_done" && <Badge className="bg-emerald-100 text-emerald-700 text-xs">已完成</Badge>}
                              </td>
                              <td className="py-2.5 px-3">{avgAi !== null ? avgAi : "—"}</td>
                              <td className="py-2.5 px-3">{avgTeacher !== null ? avgTeacher : "—"}</td>
                              <td className="py-2.5 px-3 text-right">
                                <Button size="sm" variant="ghost" onClick={() => router.push(`/teacher/project/${s.id}`)}>
                                  <Eye className="w-3.5 h-3.5 mr-1" />
                                  查看评分
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}

              {projectOverview.students.length === 0 && (
                <Card>
                  <CardContent className="py-8 text-center">
                    <p className="text-sm text-muted-foreground">暂无项目提交</p>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      )}
      {/* 🆕 推送确认弹窗 */}
      {pushTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => !isPushing && setPushTarget(null)}>
          <div className="bg-background rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center">
                <Send className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-lg">确认推送</h3>
                <p className="text-sm text-muted-foreground">向 <strong>{pushTarget.name}</strong> 推送个性化补救练习包</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mb-6">
              AI 将基于学生薄弱点自动生成定制化练习题和讲解。推送后学生可在「我的推送」中查看。
            </p>
            <div className="flex items-center justify-end gap-3">
              <Button variant="outline" size="sm" onClick={() => setPushTarget(null)} disabled={isPushing}>取消</Button>
              <Button size="sm" onClick={handlePush} disabled={isPushing}>
                {isPushing ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : null}
                确认推送
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
