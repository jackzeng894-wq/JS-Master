"use client";

import { useState, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { MarkdownContent } from "@/components/shared/MarkdownContent";
import { FileText, PenLine, Code, Loader2, BookOpen, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// ============================================================
// 类型
// ============================================================

interface NodeContent {
  diagram: string;
  explanation: string;
  codeExample: string;
}

interface CourseLectureProps {
  nodeId: string;
  nodeName: string;
  level: string;
  onReadComplete?: () => void;
  className?: string;
}

// ============================================================
// 组件
// ============================================================

const TABS = [
  { key: "explanation" as const, label: "知识讲解", icon: <BookOpen className="w-3.5 h-3.5" /> },
  { key: "diagram" as const, label: "概念图解", icon: <PenLine className="w-3.5 h-3.5" /> },
  { key: "code" as const, label: "代码示例", icon: <Code className="w-3.5 h-3.5" /> },
];

export function CourseLecture({
  nodeId,
  nodeName,
  level,
  onReadComplete,
  className,
}: CourseLectureProps) {
  const [content, setContent] = useState<NodeContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"explanation" | "diagram" | "code">("explanation");
  const [hasReadAll, setHasReadAll] = useState(false);
  const [readTabs, setReadTabs] = useState<Set<string>>(new Set());

  useEffect(() => {
    setLoading(true);
    setError(null);
    setTab("explanation");
    setHasReadAll(false);
    setReadTabs(new Set());

    fetch(`/api/knowledge/content?nodeId=${encodeURIComponent(nodeId)}`)
      .then(async (res) => {
        if (!res.ok) {
          // 降级：加载默认内容
          throw new Error("内容加载失败");
        }
        return res.json();
      })
      .then((data) => {
        setContent({
          diagram: data.diagram || "",
          explanation: data.explanation || "",
          codeExample: data.codeExample || data.code || "",
        });
      })
      .catch((err) => {
        setError(err.message || "加载失败");
      })
      .finally(() => setLoading(false));
  }, [nodeId]);

  // 追踪已读 Tab
  const handleTabChange = (key: "explanation" | "diagram" | "code") => {
    setTab(key);
    const next = new Set(readTabs);
    next.add(key);
    setReadTabs(next);

    // 所有 3 个 Tab 都读过 → 标记讲义完成
    if (next.size >= 3 && !hasReadAll) {
      setHasReadAll(true);
      onReadComplete?.();
    }
  };

  if (loading) {
    return (
      <div className={cn("p-6 space-y-4", className)}>
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-32 w-full mt-4" />
      </div>
    );
  }

  if (error || !content) {
    return (
      <div className={cn("p-6 text-center", className)}>
        <FileText className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">{error || "暂无内容"}</p>
        <p className="text-xs text-muted-foreground mt-1">
          该知识点内容正在准备中，请稍后重试
        </p>
      </div>
    );
  }

  const levelLabel = level === "beginner" ? "初级" : level === "intermediate" ? "中级" : "高级";
  const levelColor =
    level === "beginner"
      ? "bg-emerald-100 text-emerald-700"
      : level === "intermediate"
        ? "bg-amber-100 text-amber-700"
        : "bg-red-100 text-red-700";

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* 标题区 */}
      <div className="px-6 py-4 border-b border-border">
        <div className="flex items-center gap-2 mb-1">
          <FileText className="w-5 h-5 text-indigo-500" />
          <h2 className="font-heading font-semibold text-lg">{nodeName}</h2>
          <Badge className={cn("text-xs ml-1", levelColor)}>{levelLabel}</Badge>
        </div>
        {/* 阅读进度 */}
        <div className="flex items-center gap-1.5 mt-2">
          {TABS.map((t) => (
            <div
              key={t.key}
              className={cn(
                "flex-1 h-1 rounded-full transition-colors",
                readTabs.has(t.key)
                  ? "bg-emerald-400"
                  : "bg-muted-foreground/20"
              )}
            />
          ))}
          <span className="text-[10px] text-muted-foreground ml-1">
            {readTabs.size}/3
          </span>
        </div>
      </div>

      {/* Tab 导航 */}
      <div className="flex border-b border-border bg-muted/30">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => handleTabChange(t.key)}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px",
              tab === t.key
                ? "border-indigo-500 text-indigo-600 bg-white"
                : "border-transparent text-muted-foreground hover:text-foreground",
              readTabs.has(t.key) && tab !== t.key && "text-emerald-600"
            )}
          >
            {t.icon}
            {t.label}
            {readTabs.has(t.key) && (
              <span className="text-emerald-500 text-[10px]">✓</span>
            )}
          </button>
        ))}
      </div>

      {/* 内容区 */}
      <div className="flex-1 overflow-y-auto p-6 min-h-0">
        {tab === "explanation" && (
          <div className="prose prose-sm max-w-none dark:prose-invert">
            <MarkdownContent text={content.explanation} />
          </div>
        )}

        {tab === "diagram" && (
          <div>
            <div className="bg-muted/50 rounded-lg p-4 font-mono text-xs whitespace-pre-wrap overflow-x-auto">
              {content.diagram}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              💡 上图展示了 {nodeName} 的核心概念关系。绿色节点表示推荐掌握路径，红色节点表示常见易错点。
            </p>
          </div>
        )}

        {tab === "code" && (
          <div>
            <MarkdownContent
              text={"```javascript\n" + content.codeExample + "\n```"}
            />
            <div className="mt-4 p-3 bg-indigo-50 dark:bg-indigo-950/30 rounded-lg">
              <p className="text-xs text-indigo-700 dark:text-indigo-300">
                💡 提示：点击右侧「编码挑战」Tab，在代码沙箱中亲手运行这段代码，修改参数观察输出变化。
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
