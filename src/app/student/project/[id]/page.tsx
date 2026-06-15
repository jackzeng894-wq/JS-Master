"use client";

import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { ProjectWorkspace } from "@/components/student/ProjectWorkspace";

export default function StudentProjectPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  return (
    <div className="flex flex-col h-[calc(100vh-56px)]">
      {/* 顶部导航 */}
      <div className="flex items-center gap-4 px-6 py-2 border-b bg-white/80 backdrop-blur-sm">
        <Button variant="ghost" size="sm" onClick={() => router.push("/student")}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          返回工作台
        </Button>
        <h1 className="font-heading font-semibold text-lg">项目开发</h1>
      </div>

      {/* 项目工作台 */}
      <div className="flex-1 overflow-hidden">
        <ProjectWorkspace projectId={projectId} />
      </div>
    </div>
  );
}
