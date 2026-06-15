"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { X, Brain, Code, BookOpen, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

interface NodeContent {
  nodeId: string;
  nodeName: string;
  level: string;
  category: string;
  diagram: string;
  explanation: string;
  codeExample: string;
}

interface ContentPanelProps {
  nodeId: string;
  nodeName: string;
  isLocked: boolean;
  isPublished: boolean;
  onClose: () => void;
  onVerifyMastered?: () => void;
}

export function ContentPanel({
  nodeId,
  nodeName,
  isLocked,
  isPublished,
  onClose,
  onVerifyMastered,
}: ContentPanelProps) {
  const [content, setContent] = useState<NodeContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "explanation" | "diagram" | "code"
  >("explanation");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(
          `/api/knowledge/content?nodeId=${encodeURIComponent(nodeId)}`
        );
        if (res.ok) setContent(await res.json());
      } catch (e) {
        console.error("Failed to load content:", e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [nodeId]);

  const levelLabel =
    content?.level === "beginner"
      ? "初级"
      : content?.level === "intermediate"
        ? "中级"
        : "高级";
  const levelColor =
    content?.level === "beginner"
      ? "bg-emerald-100 text-emerald-700"
      : content?.level === "intermediate"
        ? "bg-amber-100 text-amber-700"
        : "bg-red-100 text-red-700";

  return (
    <div className="absolute right-4 top-4 w-[420px] max-h-[85vh] bg-card border border-border rounded-xl shadow-lg z-10 animate-in slide-in-from-right-4 duration-200 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b">
        <div>
          <h3 className="font-heading font-semibold text-lg">
            {content?.nodeName || nodeName}
          </h3>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant="outline" className="text-xs">
              {content?.category || ""}
            </Badge>
            <Badge className={cn("text-xs", levelColor)}>{levelLabel}</Badge>
            {isLocked && (
              <Badge className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                🔒 未解锁
              </Badge>
            )}
            {isPublished && (
              <Badge className="text-xs bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                📖 当前进度
              </Badge>
            )}
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : content ? (
          <div className="space-y-4">
            {/* Tab bar */}
            <div className="flex gap-1 bg-muted rounded-lg p-1">
              {([
                { key: "explanation", icon: BookOpen, label: "讲解" },
                { key: "diagram", icon: Brain, label: "图解" },
                { key: "code", icon: Code, label: "代码" },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-medium transition-colors",
                    activeTab === tab.key
                      ? "bg-white text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            {activeTab === "explanation" && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Lightbulb className="w-4 h-4 text-amber-500" />
                  <h4 className="font-medium text-sm">知识点讲解</h4>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                  {content.explanation}
                </p>
              </div>
            )}

            {activeTab === "diagram" && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="w-4 h-4 text-indigo-500" />
                  <h4 className="font-medium text-sm">概念图解</h4>
                </div>
                <div className="bg-slate-50 rounded-lg p-4 text-xs font-mono text-slate-700 whitespace-pre-wrap overflow-x-auto border">
                  {content.diagram}
                </div>
              </div>
            )}

            {activeTab === "code" && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Code className="w-4 h-4 text-emerald-500" />
                  <h4 className="font-medium text-sm">代码示例</h4>
                </div>
                <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg overflow-x-auto text-sm font-mono whitespace-pre-wrap">
                  <code>{content.codeExample}</code>
                </pre>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-8">
            该知识点暂无静态内容
          </p>
        )}
      </div>

      {/* Footer actions */}
      {!isPublished && !isLocked && (
        <div className="px-5 py-3 border-t">
          <Button
            size="sm"
            variant="outline"
            className="w-full gap-1.5"
            onClick={onVerifyMastered}
          >
            我已掌握，开始验证
          </Button>
        </div>
      )}
    </div>
  );
}
