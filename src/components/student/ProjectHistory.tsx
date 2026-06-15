"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "next/navigation";
import { FileText, Eye, Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface ProjectSummary {
  id: string;
  nodeId: string;
  nodeName: string;
  status: string;
  hasAiReview: boolean;
  hasTeacherReview: boolean;
  hasFeedback: boolean;
  aiScores: { innovation: number; practicality: number; completeness: number; difficulty: number } | null;
  teacherScores: { innovation: number; practicality: number; completeness: number; difficulty: number } | null;
  startedAt: string;
  submittedAt: string | null;
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  in_progress: { label: "进行中", color: "bg-blue-100 text-blue-700" },
  submitted: { label: "已提交", color: "bg-amber-100 text-amber-700" },
  reviewed: { label: "已分析", color: "bg-indigo-100 text-indigo-700" },
  feedback_done: { label: "已完成", color: "bg-emerald-100 text-emerald-700" },
};

export function ProjectHistory() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/student/projects");
        if (res.ok) {
          const data = await res.json();
          setProjects(data.projects || []);
        }
      } catch (e) {
        console.error("加载项目列表失败:", e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-3 p-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="flex items-center justify-center h-40">
        <div className="text-center">
          <FileText className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">暂无项目</p>
          <p className="text-xs text-muted-foreground/70 mt-1">
            从知识图谱中开始预习，然后开启项目
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4">
      {projects.map((p) => {
        const status = STATUS_MAP[p.status] || STATUS_MAP.in_progress;
        const scores = p.teacherScores || p.aiScores;
        const avgScore =
          scores
            ? Math.round(
                ((scores.innovation || 0) +
                  (scores.practicality || 0) +
                  (scores.completeness || 0) +
                  (scores.difficulty || 0)) /
                  4
              )
            : null;

        return (
          <Card key={p.id} className="hover:shadow-md transition-shadow">
            <CardContent className="py-4 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-medium text-sm truncate">
                    {p.nodeName} 项目
                  </h4>
                  <Badge className={cn("text-[10px]", status.color)}>
                    {status.label}
                  </Badge>
                  {p.hasFeedback && (
                    <Badge className="text-[10px] bg-emerald-100 text-emerald-700">
                      <Star className="w-3 h-3 mr-0.5" />
                      已反馈
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {new Date(p.startedAt).toLocaleDateString("zh-CN")}
                  {p.submittedAt &&
                    ` · 提交于 ${new Date(p.submittedAt).toLocaleDateString("zh-CN")}`}
                </p>
              </div>

              {avgScore !== null && (
                <div className="text-center">
                  <div className="text-lg font-bold text-indigo-600">{avgScore}</div>
                  <div className="text-[10px] text-muted-foreground">综合分</div>
                </div>
              )}

              <Button
                size="sm"
                variant="ghost"
                onClick={() => router.push(`/student/project/${p.id}`)}
              >
                <Eye className="w-3.5 h-3.5 mr-1" />
                查看
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
