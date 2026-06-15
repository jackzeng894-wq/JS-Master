"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import {
  ChevronLeft,
  Search,
  CheckCircle2,
  PlayCircle,
  Lock,
  BookOpen,
  Circle,
} from "lucide-react";

// ============================================================
// 类型
// ============================================================

interface CourseNode {
  id: string;
  name: string;
  level: string;
  orderIndex: number;
  status: "locked" | "available" | "completed" | "current";
}

interface CourseProgress {
  [nodeId: string]: {
    read: boolean;
    challengesCompleted: number;
    totalChallenges: number;
    verified: boolean;
  };
}

interface CourseTOCProps {
  currentNodeId: string;
  onClose?: () => void;
  className?: string;
}

// ============================================================
// 组件
// ============================================================

export function CourseTOC({ currentNodeId, onClose, className }: CourseTOCProps) {
  const router = useRouter();
  const [nodes, setNodes] = useState<CourseNode[]>([]);
  const [progress, setProgress] = useState<CourseProgress>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [graphRes, progressRes] = await Promise.all([
          fetch("/api/knowledge/graph"),
          fetch("/api/student/course/progress"),
        ]);

        if (graphRes.ok) {
          const data = await graphRes.json();
          const allNodes: CourseNode[] = (data.nodes || [])
            .sort((a: { orderIndex?: number }, b: { orderIndex?: number }) =>
              (a.orderIndex || 0) - (b.orderIndex || 0)
            )
            .map((n: { id: string; name: string; level: string; orderIndex: number }) => ({
              id: n.id,
              name: n.name,
              level: n.level,
              orderIndex: n.orderIndex,
              status: "locked" as const,
            }));

          setNodes(allNodes);
        }

        if (progressRes.ok) {
          const p = await progressRes.json();
          setProgress(p.progress || {});
        }
      } catch {
        // 静默降级
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // 基于进度计算每个节点的状态
  const nodesWithStatus = useMemo(() => {
    let foundCurrent = false;
    let prevCompleted = true;

    return nodes.map((node, idx) => {
      const p = progress[node.id];
      const isCompleted = p?.verified === true;

      let status: CourseNode["status"];
      if (isCompleted) {
        status = "completed";
      } else if (node.id === currentNodeId) {
        status = "current";
        foundCurrent = true;
      } else if (!foundCurrent && (prevCompleted || idx === 0)) {
        // 前一个完成的节点的下一个 → available
        status = "current" in progress && !progress[node.id]
          ? node.id === currentNodeId
            ? "current"
            : "available"
          : "available";
        if (status === "available" && p?.read) status = "current";
      } else {
        status = "locked";
      }

      if (!isCompleted) prevCompleted = false;

      return { ...node, status };
    });
  }, [nodes, progress, currentNodeId]);

  const filteredNodes = search
    ? nodesWithStatus.filter(
        (n) => n.name.includes(search) || n.id.includes(search)
      )
    : nodesWithStatus;

  const completedCount = nodesWithStatus.filter(
    (n) => n.status === "completed"
  ).length;

  if (loading) {
    return (
      <div className={cn("p-4 space-y-3", className)}>
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* 头部 */}
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {onClose && (
              <button
                onClick={onClose}
                className="lg:hidden p-1 rounded hover:bg-muted"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <BookOpen className="w-4 h-4 text-indigo-500" />
            <h3 className="font-heading font-semibold text-sm">课程目录</h3>
          </div>
          <Badge variant="outline" className="text-[10px]">
            {completedCount}/{nodes.length}
          </Badge>
        </div>

        {/* 总进度条 */}
        <div className="h-1 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-400 rounded-full transition-all duration-500"
            style={{
              width: `${nodes.length > 0 ? (completedCount / nodes.length) * 100 : 0}%`,
            }}
          />
        </div>

        {/* 搜索 */}
        <div className="relative mt-3">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8 h-8 text-xs"
            placeholder="搜索知识点..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* 节点列表 */}
      <ScrollArea className="flex-1">
        <div className="p-2">
          {filteredNodes.map((node, idx) => {
            const p = progress[node.id];
            const isCurrent = node.id === currentNodeId;

            return (
              <button
                key={node.id}
                onClick={() => {
                  if (node.status !== "locked") {
                    router.push(`/student/course/${node.id}`);
                  }
                }}
                disabled={node.status === "locked"}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors mb-0.5",
                  isCurrent
                    ? "bg-indigo-50 border border-indigo-200"
                    : node.status === "locked"
                      ? "opacity-50 cursor-not-allowed"
                      : "hover:bg-muted"
                )}
              >
                {/* 状态图标 */}
                {node.status === "completed" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                ) : node.status === "current" || isCurrent ? (
                  <PlayCircle className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                ) : node.status === "locked" ? (
                  <Lock className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-muted-foreground/40 flex-shrink-0" />
                )}

                {/* 节点信息 */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "text-xs truncate",
                        node.status === "completed"
                          ? "line-through text-muted-foreground"
                          : isCurrent
                            ? "font-medium text-indigo-700"
                            : ""
                      )}
                    >
                      {node.name}
                    </span>
                  </div>
                  {/* 步骤进度 */}
                  {p && (node.status === "current" || isCurrent) && (
                    <div className="flex items-center gap-1 mt-1">
                      {[
                        { done: p.read, label: "读" },
                        {
                          done: p.challengesCompleted >= p.totalChallenges && p.totalChallenges > 0,
                          label: "练",
                        },
                        { done: p.verified, label: "验" },
                      ].map((step) => (
                        <div
                          key={step.label}
                          className={cn(
                            "w-4 h-4 rounded-full flex items-center justify-center text-[9px]",
                            step.done
                              ? "bg-emerald-100 text-emerald-600"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {step.done ? "✓" : step.label}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 序号 */}
                <span className="text-[10px] text-muted-foreground flex-shrink-0">
                  {idx + 1}
                </span>
              </button>
            );
          })}

          {filteredNodes.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-8">
              未找到匹配的知识点
            </p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
