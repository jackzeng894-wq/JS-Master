"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

/**
 * /student/course — 自动重定向到当前学习进度的节点或第一个可学节点
 */
export default function CourseRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    async function redirect() {
      try {
        // 1. 获取图谱节点列表
        const graphRes = await fetch("/api/knowledge/graph");
        if (!graphRes.ok) throw new Error("加载失败");
        const graphData = await graphRes.json();
        const nodes: Array<{
          id: string;
          name: string;
          orderIndex: number;
          isLocked: boolean;
        }> = graphData.nodes || [];

        // 按 orderIndex 排序
        nodes.sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));

        // 2. 获取进度
        let progressData: Record<
          string,
          { read: boolean; challengesCompleted: number; verified: boolean }
        > = {};
        try {
          const progressRes = await fetch("/api/student/course/progress");
          if (progressRes.ok) {
            const p = await progressRes.json();
            progressData = p.progress || {};
          }
        } catch {
          // 无进度，静默降级
        }

        // 3. 找到第一个未完成的节点
        let targetNodeId: string | null = null;

        // 先找有进度的第一个未验证节点
        for (const node of nodes) {
          const p = progressData[node.id];
          if (p?.read && !p?.verified) {
            // 有在读但未验证 → 继续这个节点
            targetNodeId = node.id;
            break;
          }
        }

        // 如果全部验证通过或有进度，找第一个未验证的
        if (!targetNodeId) {
          for (const node of nodes) {
            const p = progressData[node.id];
            if (!p?.verified) {
              targetNodeId = node.id;
              break;
            }
          }
        }

        // 如果所有都完成了，回到第一个
        if (!targetNodeId && nodes.length > 0) {
          targetNodeId = nodes[0].id;
        }

        // 4. 跳转
        if (targetNodeId) {
          router.replace(`/student/course/${targetNodeId}`);
        }
      } catch {
        // 降级：直接跳到第一个节点
        router.replace("/student/course/variables");
      }
    }

    redirect();
  }, [router]);

  return (
    <div className="flex items-center justify-center h-[calc(100vh-56px)]">
      <div className="text-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">正在加载课程...</p>
      </div>
    </div>
  );
}
