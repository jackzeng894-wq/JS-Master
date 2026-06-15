"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Search,
  Sparkles,
  X,
  Loader2,
  FileText,
  Brain,
  PenLine,
  Play,
  Code,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ContentPanel } from "@/components/knowledge/ContentPanel";
import { VerifyDialog } from "@/components/knowledge/VerifyDialog";
import { EChartsKnowledgeGraph } from "@/components/knowledge/EChartsKnowledgeGraph";
import { useSSEStream } from "@/hooks/useSSEStream";
import { MarkdownContent } from "@/components/shared/MarkdownContent";

// ============================================================
// 类型
// ============================================================

interface GraphNodeData {
  id: string;
  name: string;
  level: string;
  category: string;
  score: number | null;
  isLocked: boolean;
  isRecommended: boolean;
  isMastered: boolean;
  isCurrentProgress: boolean;
  isPublished: boolean;
}

interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  isLocked?: boolean;
}

interface GraphSettings {
  currentKnowledgeNodeId: string;
  publishedPreviewId: string | null;
  progressNodeName: string;
}

// ============================================================
// 颜色映射（复用现有逻辑）
// ============================================================

function getNodeClass(score: number | null, isLocked: boolean): string {
  if (isLocked) return "bg-slate-300 border-slate-400";
  if (score === null) return "bg-slate-300";
  if (score >= 80) return "bg-emerald-400";
  if (score >= 60) return "bg-amber-400";
  if (score >= 40) return "bg-orange-400";
  return "bg-red-400";
}

function getScoreLabel(score: number | null, isLocked: boolean): string {
  if (isLocked) return "未解锁";
  if (score === null) return "未学习";
  if (score >= 80) return "已掌握";
  if (score >= 60) return "学习中";
  if (score >= 40) return "薄弱";
  return "严重薄弱";
}

// ============================================================
// 节点详情面板（已解锁节点 — 生成资源）
// ============================================================

const RESOURCE_ICONS: Record<string, React.ReactNode> = {
  "讲解文档": <FileText className="w-4 h-4" />,
  "思维导图": <Brain className="w-4 h-4" />,
  "练习题": <PenLine className="w-4 h-4" />,
  "视频课件": <Play className="w-4 h-4" />,
  "实操案例": <Code className="w-4 h-4" />,
  "拓展阅读": <BookOpen className="w-4 h-4" />,
};

function NodeDetailPanel({
  node,
  isPublished,
  onClose,
  onStartPreview,
}: {
  node: GraphNodeData;
  isPublished: boolean;
  onClose: () => void;
  onStartPreview: () => void;
}) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<{ label: string; done: boolean }[]>([]);
  const [results, setResults] = useState<{ label: string; type: string; content: Record<string, unknown> }[]>([]);
  const [viewingResult, setViewingResult] = useState<{ label: string; content: Record<string, unknown> } | null>(null);
  const { startStream } = useSSEStream();

  const handleGenerate = async () => {
    setIsGenerating(true);
    setProgress([]);
    setResults([]);

    await startStream(
      "/api/agent/generate",
      { nodeId: node.id, nodeName: node.name, level: node.level },
      (data) => {
        if (data.type === "progress") {
          setProgress((prev) => [...prev, { label: String(data.label || ""), done: false }]);
        } else if (data.type === "item_complete") {
          setProgress((prev) =>
            prev.map((p) => (p.label === data.label ? { ...p, done: true } : p))
          );
          setResults((prev) => [
            ...prev,
            { label: String(data.label || ""), type: String(data.resourceType || ""), content: (data.content as Record<string, unknown>) || {} },
          ]);
        } else if (data.type === "error") {
          alert("生成失败：" + (data.message || "未知错误"));
        }
      },
      1, // 资源生成允许重试 1 次
    );

    // Ensure final state if stream ended without complete
    setIsGenerating(false);
  };

  return (
    <div className="absolute right-4 top-4 w-80 bg-card border border-border rounded-xl shadow-lg p-5 z-10 animate-in slide-in-from-right-4 duration-200 max-h-[80vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-heading font-semibold text-lg">{node.name}</h3>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="w-4 h-4" />
        </Button>
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">{node.category}</Badge>
          <Badge
            className={cn(
              "text-xs",
              node.level === "beginner"
                ? "bg-emerald-100 text-emerald-700"
                : node.level === "intermediate"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-red-100 text-red-700"
            )}
          >
            {node.level === "beginner" ? "初级" : node.level === "intermediate" ? "中级" : "高级"}
          </Badge>
        </div>

        <div>
          <p className="text-xs text-muted-foreground mb-1">掌握度</p>
          <div className="flex items-center gap-2">
            <div className={cn("w-3 h-3 rounded-full", getNodeClass(node.score, node.isLocked))} />
            <span className="text-sm font-medium">
              {node.score === null ? "未学习" : `${node.score}%`}
            </span>
            <span className="text-xs text-muted-foreground">
              {getScoreLabel(node.score, node.isLocked)}
            </span>
          </div>
        </div>

        {/* 已发布/当前进度 → 开始预习 */}
        {isPublished && (
          <Button size="sm" className="w-full gap-1.5" onClick={onStartPreview}>
            <Sparkles className="w-4 h-4" />
            开始预习
          </Button>
        )}

        {/* 未发布 → 生成资源 */}
        {!isPublished && !isGenerating && results.length === 0 && (
          <Button size="sm" className="w-full gap-1.5" onClick={handleGenerate}>
            <Sparkles className="w-4 h-4" />
            生成学习资源
          </Button>
        )}

        {/* 生成进度 */}
        {isGenerating && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              AI 正在生成...
            </p>
            {progress.map((p) => (
              <div key={p.label} className="flex items-center gap-2 text-xs">
                {RESOURCE_ICONS[p.label] || <Sparkles className="w-3 h-3" />}
                <span className={p.done ? "text-emerald-600" : "text-muted-foreground"}>
                  {p.label}
                </span>
                {p.done && <Badge className="text-[10px] bg-emerald-100 text-emerald-700">完成</Badge>}
                {!p.done && <Loader2 className="w-3 h-3 animate-spin ml-auto" />}
              </div>
            ))}
          </div>
        )}

        {/* 生成结果 */}
        {results.length > 0 && !isGenerating && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-emerald-600 mb-1">
              ✅ 已生成 {results.length} 种资源（点击查看）
            </p>
            {results.map((r) => (
              <button
                key={r.label}
                className="w-full flex items-center gap-2 text-xs py-2 px-2 rounded bg-muted/50 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer text-left"
                onClick={() => setViewingResult({ label: r.label, content: r.content })}
              >
                {RESOURCE_ICONS[r.label] || <Sparkles className="w-3 h-3" />}
                {r.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 查看结果弹窗 */}
      {viewingResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={() => setViewingResult(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full mx-4 max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="font-heading font-semibold text-lg">
                {viewingResult.label} — {node.name}
              </h3>
              <Button variant="ghost" size="icon" onClick={() => setViewingResult(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 min-h-0">
              {viewingResult.content.markdown ? (
                <MarkdownContent text={viewingResult.content.markdown as string} />
              ) : viewingResult.content.tree ? (
                <div>
                  <p className="font-heading font-semibold text-lg mb-4">{viewingResult.content.root as string || node.name}</p>
                  {Object.entries(viewingResult.content.tree as Record<string, string[]>).map(([key, items]) => (
                    <div key={key} className="mb-4">
                      <p className="font-medium text-sm text-indigo-600 mb-1.5">{key}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((item, i) => (
                          <span key={i} className="px-2 py-1 bg-muted rounded-lg text-xs">{item}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : viewingResult.content.questions ? (
                <div className="space-y-4">
                  {(viewingResult.content.questions as Array<Record<string, unknown>>).map((q, i) => (
                    <div key={i} className="border rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge className="text-[10px]">{q.type === "single" ? "单选" : q.type === "fill" ? "填空" : q.type === "code" ? "编程" : String(q.type)}</Badge>
                        <Badge className={cn("text-[10px]", q.difficulty === "easy" ? "bg-emerald-100 text-emerald-700" : q.difficulty === "hard" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700")}>
                          {q.difficulty === "easy" ? "简单" : q.difficulty === "hard" ? "困难" : "中等"}
                        </Badge>
                      </div>
                      <p className="text-sm font-medium mb-2">{String(q.stem)}</p>
                      <div className="mt-2 p-2 bg-muted rounded-lg text-xs text-muted-foreground">
                        <strong>解析：</strong>{String(q.explanation || "")}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="text-xs whitespace-pre-wrap text-muted-foreground">
                  {JSON.stringify(viewingResult.content, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// 主页面
// ============================================================

export default function KnowledgeGraphPage() {
  const router = useRouter();
  const [nodes, setNodes] = useState<GraphNodeData[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [settings, setSettings] = useState<GraphSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
  const [search, setSearch] = useState("");

  // ContentPanel / VerifyDialog 状态
  const [contentNode, setContentNode] = useState<GraphNodeData | null>(null);
  const [verifyNode, setVerifyNode] = useState<GraphNodeData | null>(null);

  // 加载知识图谱数据
  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/knowledge/graph");
        if (!res.ok) throw new Error("加载失败");
        const data = await res.json();
        setNodes(data.nodes);
        setEdges(data.edges);
        setSettings(data.settings);
      } catch (e) {
        console.error("加载知识图谱失败:", e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // 开始预习
  const handleStartPreview = async (node: GraphNodeData) => {
    try {
      const res = await fetch("/api/student/preview/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId: node.id }),
      });
      if (res.ok) {
        // 刷新节点状态
        const graphRes = await fetch("/api/knowledge/graph");
        if (graphRes.ok) {
          const data = await graphRes.json();
          setNodes(data.nodes);
          setSettings(data.settings);
        }
        setSelectedNode(null);
      }
    } catch (e) {
      console.error("开始预习失败:", e);
    }
  };

  // 知识验证通过
  const handleVerifyPassed = async (nodeId: string, _score: number) => {
    setVerifyNode(null);
    // 刷新节点状态
    try {
      const res = await fetch("/api/knowledge/graph");
      if (res.ok) {
        const data = await res.json();
        setNodes(data.nodes);
        setSettings(data.settings);
      }
    } catch { /* ignore */ }
  };

  const filteredNodes = search
    ? nodes.filter((n) => n.name.includes(search) || n.id.includes(search))
    : nodes;

  // ECharts 节点点击处理
  const handleNodeClick = (node: GraphNodeData) => {
    if (node.isLocked) {
      setContentNode(node);
    } else {
      setSelectedNode(node);
    }
  };

  const publishedNodeId = settings?.publishedPreviewId;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-56px)]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-56px)]">
      {/* 工具栏 */}
      <div className="flex items-center gap-4 px-6 py-3 border-b border-border bg-white/80 backdrop-blur-sm">
        <Button variant="ghost" size="sm" onClick={() => router.push("/student")}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          返回工作台
        </Button>
        <h1 className="font-heading font-semibold text-lg">JS 知识图谱</h1>
        {settings && (
          <Badge variant="outline" className="text-xs">
            当前进度：{settings.progressNodeName}
          </Badge>
        )}
        <div className="flex-1" />
        <div className="relative w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="搜索知识点..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* 图谱区域 — ECharts 层次布局知识图谱 */}
      <div className="flex-1 relative overflow-hidden bg-gradient-to-b from-emerald-50/40 via-amber-50/30 to-red-50/40">
        <EChartsKnowledgeGraph
          nodes={filteredNodes}
          edges={edges.filter(
            (e) =>
              filteredNodes.some((n) => n.id === e.from) &&
              filteredNodes.some((n) => n.id === e.to)
          )}
          onNodeClick={handleNodeClick}
        />

        {/* 已解锁节点详情面板（生成资源 + 开始预习） */}
        {selectedNode && !selectedNode.isLocked && (
          <NodeDetailPanel
            node={selectedNode}
            isPublished={publishedNodeId === selectedNode.id}
            onClose={() => setSelectedNode(null)}
            onStartPreview={() => handleStartPreview(selectedNode)}
          />
        )}

        {/* 锁定节点 → ContentPanel */}
        {contentNode && contentNode.isLocked && (
          <ContentPanel
            nodeId={contentNode.id}
            nodeName={contentNode.name}
            isLocked={true}
            isPublished={false}
            onClose={() => setContentNode(null)}
            onVerifyMastered={() => {
              setContentNode(null);
              setVerifyNode(contentNode);
            }}
          />
        )}

        {/* 掌握验证弹窗 */}
        {verifyNode && (
          <VerifyDialog
            nodeId={verifyNode.id}
            nodeName={verifyNode.name}
            onClose={() => setVerifyNode(null)}
            onPassed={(score) => handleVerifyPassed(verifyNode.id, score)}
          />
        )}
      </div>
    </div>
  );
}
