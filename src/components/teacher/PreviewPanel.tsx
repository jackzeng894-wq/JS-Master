"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  Sparkles,
  FileText,
  Brain,
  PenLine,
  Play,
  Code,
  BookOpen,
  Loader2,
  CheckCircle2,
  Send,
  Eye,
} from "lucide-react";

const RESOURCE_ICONS: Record<string, React.ReactNode> = {
  lecture: <FileText className="w-4 h-4" />,
  mindmap: <Brain className="w-4 h-4" />,
  quiz: <PenLine className="w-4 h-4" />,
  "video-script": <Play className="w-4 h-4" />,
  practice: <Code className="w-4 h-4" />,
  extended: <BookOpen className="w-4 h-4" />,
};

const RESOURCE_LABELS: Record<string, string> = {
  lecture: "讲解文档",
  mindmap: "思维导图",
  quiz: "练习题",
  "video-script": "视频课件",
  practice: "实操案例",
  extended: "拓展阅读",
};

type Tier = "basic" | "standard" | "challenge";

interface GenerationProgress {
  tier: string;
  label: string;
  resourceType: string;
  done: boolean;
}

interface GeneratedItem {
  tier: string;
  resourceType: string;
  label: string;
  content: Record<string, unknown>;
}

interface PreviewPanelProps {
  nodeId: string | null;
  nodeName: string;
  isPublished: boolean;
  onPublish: () => void;
}

export function PreviewPanel({
  nodeId,
  nodeName,
  isPublished,
  onPublish,
}: PreviewPanelProps) {
  const [activeTier, setActiveTier] = useState<Tier>("standard");
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress[]>([]);
  const [results, setResults] = useState<GeneratedItem[]>([]);
  const [selectedResult, setSelectedResult] = useState<GeneratedItem | null>(null);

  const tierResults = results.filter((r) => r.tier === activeTier || r.tier === "shared");

  const handleGenerate = async () => {
    if (!nodeId) return;
    setIsGenerating(true);
    setProgress([]);
    setResults([]);

    try {
      const res = await fetch("/api/teacher/preview/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId }),
      });

      if (!res.ok || !res.body) throw new Error("请求失败");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "progress") {
              setProgress((prev) => [
                ...prev,
                { tier: data.tier, label: data.label, resourceType: data.resourceType, done: false },
              ]);
            } else if (data.type === "item_complete") {
              setProgress((prev) =>
                prev.map((p) =>
                  p.label === data.label && p.tier === data.tier
                    ? { ...p, done: true }
                    : p
                )
              );
              setResults((prev) => [
                ...prev,
                {
                  tier: data.tier,
                  resourceType: data.resourceType,
                  label: data.label,
                  content: data.content,
                },
              ]);
            } else if (data.type === "error_item") {
              setProgress((prev) =>
                prev.map((p) =>
                  p.label === data.label && p.tier === data.tier
                    ? { ...p, done: true }
                    : p
                )
              );
            }
          } catch { /* skip */ }
        }
      }
    } catch (e) {
      console.error("生成失败:", e);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 生成区域 */}
      {!isPublished && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              资源生成 — {nodeName}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              将为 3 个学生层次（基础/标准/挑战）生成分层预习资源，共 16 份（1 份共享导图 + 3×5 分层内容）
            </p>
            {!isGenerating && progress.length === 0 && (
              <Button onClick={handleGenerate} disabled={!nodeId} className="gap-1.5">
                <Sparkles className="w-4 h-4" />
                开始生成
              </Button>
            )}

            {/* 进度 */}
            {isGenerating && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  AI 正在生成分层资源...
                </p>
                {TIER_CONFIG.map((tier) => {
                  const tierProgress = progress.filter((p) => p.tier === tier.key);
                  const tierDone = tierProgress.filter((p) => p.done).length;
                  return (
                    <div key={tier.key} className="text-xs">
                      <span className="font-medium">{tier.label}</span>
                      <span className="text-muted-foreground ml-2">
                        {tierDone}/{tierProgress.length || 5} 完成
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 发布按钮 */}
      {results.length >= 15 && !isPublished && (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="py-4 flex items-center justify-between">
            <div>
              <p className="font-medium text-sm text-emerald-700">
                ✅ 全部 {results.length} 份资源已生成
              </p>
              <p className="text-xs text-emerald-600">发布后学生即可开始预习</p>
            </div>
            <Button onClick={onPublish} size="sm" className="gap-1.5" variant="default">
              <Send className="w-3.5 h-3.5" />
              发布预习
            </Button>
          </CardContent>
        </Card>
      )}

      {isPublished && (
        <Card className="border-indigo-200 bg-indigo-50">
          <CardContent className="py-4">
            <p className="font-medium text-sm text-indigo-700">
              ✅ 预习已发布 — {nodeName}
            </p>
            <p className="text-xs text-indigo-600">学生端已可查看预习资料</p>
          </CardContent>
        </Card>
      )}

      {/* 结果查看 */}
      {results.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">生成结果预览</CardTitle>
            <div className="flex gap-1 bg-muted rounded-lg p-1 mt-2">
              {TIER_CONFIG.map((tier) => (
                <button
                  key={tier.key}
                  onClick={() => setActiveTier(tier.key)}
                  className={cn(
                    "flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors",
                    activeTier === tier.key
                      ? "bg-white text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tier.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-1.5">
              {tierResults.map((item, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedResult(item)}
                  className="w-full flex items-center gap-2 text-xs py-2 px-3 rounded-lg hover:bg-indigo-50 hover:text-indigo-700 transition-colors text-left"
                >
                  {RESOURCE_ICONS[item.resourceType] || <FileText className="w-3.5 h-3.5" />}
                  {item.label}
                  <Badge variant="outline" className="text-[10px] ml-auto">
                    {item.tier === "shared" ? "共享" : activeTier}
                  </Badge>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 查看弹窗 */}
      {selectedResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={() => setSelectedResult(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full mx-4 max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b">
              <h3 className="font-heading font-semibold">
                {selectedResult.label} — {nodeName}
              </h3>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setSelectedResult(null)}
              >
                <Eye className="w-4 h-4" />
              </Button>
            </div>
            <ScrollArea className="flex-1 p-5">
              {selectedResult.content.markdown ? (
                <div
                  className="prose prose-sm max-w-none whitespace-pre-wrap text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{
                    __html: (selectedResult.content.markdown as string)
                      .replace(/^### (.+)$/gm, '<h3 class="text-base font-bold mt-4 mb-2">$1</h3>')
                      .replace(/^## (.+)$/gm, '<h2 class="text-lg font-bold mt-5 mb-3">$1</h2>')
                      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
                      .replace(/`([^`]+)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-xs text-indigo-600">$1</code>')
                      .replace(/```javascript\n?([\s\S]*?)```/g, '<pre class="bg-slate-900 text-slate-100 p-4 rounded-lg overflow-x-auto my-3 text-xs"><code>$1</code></pre>'),
                  }}
                />
              ) : (
                <pre className="text-xs whitespace-pre-wrap">
                  {JSON.stringify(selectedResult.content, null, 2)}
                </pre>
              )}
            </ScrollArea>
          </div>
        </div>
      )}
    </div>
  );
}

const TIER_CONFIG: Array<{ key: Tier; label: string }> = [
  { key: "basic", label: "基础层" },
  { key: "standard", label: "标准层" },
  { key: "challenge", label: "挑战层" },
];
