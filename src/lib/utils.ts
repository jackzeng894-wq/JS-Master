import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins} 分 ${secs} 秒`;
}

export function getLevelLabel(level: string): string {
  const map: Record<string, string> = {
    beginner: "初级",
    intermediate: "中级",
    advanced: "高级",
  };
  return map[level] || level;
}

export function getLevelColor(level: string): string {
  const map: Record<string, string> = {
    beginner: "bg-emerald-100 text-emerald-700",
    intermediate: "bg-amber-100 text-amber-700",
    advanced: "bg-red-100 text-red-700",
  };
  return map[level] || "";
}

export function getResourceLabel(type: string): string {
  const map: Record<string, string> = {
    lecture: "讲解文档",
    mindmap: "思维导图",
    quiz: "练习题",
    "video-script": "视频课件",
    practice: "实操案例",
    extended: "拓展阅读",
  };
  return map[type] || type;
}

export function getResourceIcon(type: string): string {
  const map: Record<string, string> = {
    lecture: "📄",
    mindmap: "🧠",
    quiz: "📝",
    "video-script": "🎬",
    practice: "💻",
    extended: "📚",
  };
  return map[type] || "📄";
}
