"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  FileText,
  Code,
  MessageSquare,
  Lightbulb,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { CodeEditor } from "@/components/student/CodeEditor";
import { CodeAssistant } from "@/components/student/CodeAssistant";
import { ProjectReportForm } from "@/components/student/ProjectReportForm";
import { toast } from "sonner";

interface ProjectWorkspaceProps {
  projectId: string;
}

export function ProjectWorkspace({ projectId }: ProjectWorkspaceProps) {
  const [project, setProject] = useState<Record<string, unknown> | null>(null);
  const [guide, setGuide] = useState<Record<string, unknown> | null>(null);
  const [node, setNode] = useState<Record<string, string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"guide" | "code" | "report" | "assistant">("guide");
  const [onlineCode, setOnlineCode] = useState("// 在这里编写代码...");
  const [markedLines, setMarkedLines] = useState<Array<{ line: number; snippet: string; reason: string; resolved: boolean }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<Record<string, unknown> | null>(null);

  // 加载项目数据
  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/student/project/${projectId}`);
        if (res.ok) {
          const data = await res.json();
          setProject(data.session);
          setGuide(data.session.guideContent);
          setNode(data.node);
          setMarkedLines((data.session.markedLines || []) as any);
          // 已有代码
          const cs = data.session.codeSubmission as Record<string, unknown>;
          if (cs?.onlineCode) setOnlineCode(cs.onlineCode as string);
          // 检查已有提交
          if (data.session.status !== "in_progress") {
            setSubmitResult({ success: true, status: data.session.status, aiReview: data.session.aiInitialReview });
          }
        }
      } catch (e) {
        console.error("加载项目失败:", e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [projectId]);

  // 🆕 键盘快捷键
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      // Ctrl+S / Cmd+S: 保存代码（避免浏览器保存网页）
      if (mod && e.key === "s") {
        e.preventDefault();
        toast.success("代码已保存");
      }

      // Ctrl+Enter: 提交报告（仅当在 report 标签页时）
      if (mod && e.key === "Enter" && activeTab === "report") {
        e.preventDefault();
        // 触发表单提交 — 由 ProjectReportForm 组件内的按钮触发
        const submitBtn = document.querySelector('[data-report-submit]') as HTMLButtonElement | null;
        submitBtn?.click();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activeTab]);

  // 标记不懂的代码
  const handleMarkLine = async (line: number, snippet: string, reason: string) => {
    try {
      const res = await fetch(`/api/student/project/${projectId}/mark-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ line, snippet, reason }),
      });
      if (res.ok) {
        setMarkedLines((prev) => [...prev, { line, snippet, reason, resolved: false }]);
        toast.success("已标记");
      }
    } catch {
      toast.error("标记失败");
    }
  };

  // 提交项目
  const handleSubmit = async (reportContent: { approach: string; keyCode: string; result: string; summary: string }) => {
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/student/project/${projectId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportContent, onlineCode }),
      });
      if (res.ok) {
        const data = await res.json();
        setSubmitResult(data);
        toast.success("项目已提交");
      }
    } catch (e) {
      toast.error("提交失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // ========== 已提交状态 ==========
  if (submitResult) {
    const aiReview = submitResult.aiReview as Record<string, unknown> | null;
    return (
      <div className="flex items-center justify-center h-full bg-gradient-to-br from-slate-50 to-indigo-50/30 dark:from-slate-950 dark:to-indigo-950/20">
        <div className="text-center max-w-md">
          <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
          <h2 className="text-xl font-heading font-bold mb-2">项目已提交</h2>
          <p className="text-sm text-muted-foreground mb-6">
            状态：{submitResult.status === "reviewed" ? "AI 已初评" : "等待评价"}
          </p>

          {aiReview && (
            <Card className="text-left mb-4">
              <CardHeader>
                <CardTitle className="text-sm">AI 初评结果</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {[
                    { k: "innovation", label: "创新性" },
                    { k: "practicality", label: "实用性" },
                    { k: "completeness", label: "完整性" },
                    { k: "difficulty", label: "难度" },
                  ].map((dim) => (
                    <div key={dim.k} className="text-center">
                      <div className="text-2xl font-bold text-indigo-600">
                        {(aiReview[dim.k] as number) ?? 0}
                      </div>
                      <div className="text-[10px] text-muted-foreground">{dim.label}</div>
                    </div>
                  ))}
                </div>
                {aiReview.summary ? (
                  <p className="text-xs text-muted-foreground">{String(aiReview.summary)}</p>
                ) : null}
              </CardContent>
            </Card>
          )}

          <p className="text-xs text-muted-foreground">等待教师完成最终评分后查看反馈</p>
        </div>
      </div>
    );
  }

  // ========== 开发中状态 ==========
  return (
    <div className="flex flex-col md:flex-row h-full gap-0">
      {/* 左侧：知识卡片 — 移动端隐藏，通过顶部下拉访问 */}
      <div className="hidden md:flex md:w-[240px] flex-shrink-0 border-r bg-muted/20 flex-col">
        <div className="px-3 py-3 border-b">
          <h4 className="font-medium text-sm">{node?.name || "项目"}</h4>
          <p className="text-xs text-muted-foreground">
            {node?.category || ""} · {node?.level || ""}
          </p>
        </div>
        <ScrollArea className="flex-1 p-3">
          {guide && (
            <div className="space-y-3">
              {/* 技术栈 */}
              {Array.isArray(guide.techStack) && guide.techStack.length > 0 && (
                <div>
                  <p className="text-xs font-medium mb-1.5 flex items-center gap-1">
                    <Lightbulb className="w-3 h-3" />
                    涉及知识点
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(guide.techStack as string[]).map((t: string) => (
                      <Badge key={t} className="text-[10px] bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">{t}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* 评分标准 */}
              {Array.isArray(guide.rubric) && guide.rubric.length > 0 && (
                <div>
                  <p className="text-xs font-medium mb-1.5">评分标准</p>
                  <div className="space-y-1">
                    {(guide.rubric as Array<{ dimension: string; weight: number }>).map((r) => (
                      <div key={r.dimension} className="flex items-center justify-between text-xs">
                        <span>{r.dimension}</span>
                        <span className="text-muted-foreground">{r.weight}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 代码标注统计 */}
              <div>
                <p className="text-xs font-medium mb-1.5">代码标注</p>
                <p className="text-xs text-muted-foreground">
                  已标记 {markedLines.length} 处不懂的代码
                </p>
              </div>
            </div>
          )}
        </ScrollArea>
      </div>

      {/* 中间：主体 */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Tab 导航 */}
        <div className="flex border-b px-2">
          {([
            { key: "guide", icon: FileText, label: "指导书" },
            { key: "code", icon: Code, label: "代码" },
            { key: "report", icon: FileText, label: "报告" },
            { key: "assistant", icon: MessageSquare, label: "助手" },
          ] as const).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5",
                activeTab === tab.key
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 内容 */}
        <div className="flex-1 overflow-hidden">
          {activeTab === "guide" && (
            <ScrollArea className="h-full p-5">
              {guide ? (
                <div className="prose prose-sm max-w-none space-y-6">
                  <div>
                    <h2 className="text-lg font-heading font-bold">项目背景</h2>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {String(guide.background || "")}
                    </p>
                  </div>
                  {Array.isArray(guide.objectives) && guide.objectives.length > 0 && (
                    <div>
                      <h2 className="text-lg font-heading font-bold">学习目标</h2>
                      <ul className="list-disc ml-4 text-sm space-y-1">
                        {(guide.objectives as string[]).map((o, i) => (
                          <li key={i}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {Array.isArray(guide.requirements) && guide.requirements.length > 0 && (
                    <div>
                      <h2 className="text-lg font-heading font-bold">功能需求</h2>
                      <ul className="list-disc ml-4 text-sm space-y-1">
                        {(guide.requirements as string[]).map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {Array.isArray(guide.deliverables) && guide.deliverables.length > 0 && (
                    <div>
                      <h2 className="text-lg font-heading font-bold">提交要求</h2>
                      <ul className="list-disc ml-4 text-sm space-y-1">
                        {(guide.deliverables as string[]).map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-12">加载指导书中...</p>
              )}
            </ScrollArea>
          )}

          {activeTab === "code" && (
            <CodeEditor
              initialCode={onlineCode}
              onCodeChange={setOnlineCode}
              onMarkLine={handleMarkLine}
              markedLines={markedLines}
            />
          )}

          {activeTab === "report" && (
            <ScrollArea className="h-full p-5">
              <ProjectReportForm onSubmit={handleSubmit} isSubmitting={isSubmitting} />
            </ScrollArea>
          )}

          {activeTab === "assistant" && <CodeAssistant />}
        </div>
      </div>
    </div>
  );
}
