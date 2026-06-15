"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Loader2, FileText, Download, Copy, Check } from "lucide-react";
import { toast } from "sonner";

interface ReportGeneratorProps {
  studentId?: string;
  studentName?: string;
  onClose?: () => void;
}

interface ReportSection {
  heading: string;
  body: string;
}

export function ReportGenerator({
  studentId,
  studentName,
  onClose,
}: ReportGeneratorProps) {
  const [sections, setSections] = useState<ReportSection[]>([]);
  const [title, setTitle] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [totalSections, setTotalSections] = useState(6);
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [sections]);

  const generate = async (type: "individual" | "class") => {
    setIsGenerating(true);
    setSections([]);
    setTitle("");
    setProgress(0);

    try {
      const res = await fetch("/api/teacher/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: type === "individual" ? studentId : undefined,
          reportType: type,
        }),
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

            if (data.type === "report_start") {
              // 开始
            } else if (data.type === "section_progress") {
              setProgress(data.section);
              setTotalSections(data.total);
            } else if (data.type === "section_complete") {
              setSections((prev) => [
                ...prev,
                { heading: data.heading, body: data.body },
              ]);
            } else if (data.type === "report_complete") {
              setTitle(data.title);
            } else if (data.type === "error") {
              toast.error(data.message || "报告生成失败");
            }
          } catch { /* skip */ }
        }
      }
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "报告生成失败，请重试"
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const fullMarkdown = [
    `# ${title || "学习报告"}`,
    ...sections.map((s) => `## ${s.heading}\n\n${s.body}`),
  ].join("\n\n");

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullMarkdown);
    setCopied(true);
    toast.success("已复制到剪贴板");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([fullMarkdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title || "学习报告"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("报告已下载");
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 border-b flex-shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="w-5 h-5 text-indigo-500" />
            学习报告
            {studentName && (
              <span className="text-sm text-muted-foreground font-normal">
                — {studentName}
              </span>
            )}
          </CardTitle>
          <div className="flex items-center gap-1">
            {onClose && (
              <Button variant="ghost" size="sm" onClick={onClose}>
                关闭
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      {/* 生成按钮 */}
      <div className="px-4 py-3 border-b flex-shrink-0 flex items-center gap-2">
        <Button
          size="sm"
          onClick={() => generate("individual")}
          disabled={isGenerating || !studentId}
          className="gap-1.5"
        >
          {isGenerating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <FileText className="w-3.5 h-3.5" />
          )}
          生成个人报告
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => generate("class")}
          disabled={isGenerating}
          className="gap-1.5"
        >
          班级概览
        </Button>
        {isGenerating && (
          <Badge variant="secondary" className="text-xs">
            {progress}/{totalSections}
          </Badge>
        )}
      </div>

      {/* 报告预览 */}
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4" ref={scrollRef}>
          {sections.length === 0 && !isGenerating && (
            <div className="text-center py-12">
              <FileText className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">
                点击上方按钮生成学习报告
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                报告将通过 AI 实时生成，逐章节显示
              </p>
            </div>
          )}

          {isGenerating && sections.length === 0 && (
            <div className="text-center py-12">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">正在生成报告...</p>
            </div>
          )}

          {title && sections.length > 0 && (
            <div className="mb-3">
              <h2 className="text-lg font-heading font-bold">{title}</h2>
            </div>
          )}

          {sections.map((section, i) => (
            <div key={i} className="border rounded-lg p-4">
              <h3 className="font-medium text-sm mb-2 text-indigo-700">
                {section.heading}
              </h3>
              <div className="text-sm whitespace-pre-wrap text-muted-foreground leading-relaxed">
                {section.body}
              </div>
            </div>
          ))}

          {sections.length > 0 && !isGenerating && (
            <div className="flex gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopy}
                className="gap-1.5"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copied ? "已复制" : "复制"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleDownload}
                className="gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                下载 .md
              </Button>
            </div>
          )}
        </div>
      </ScrollArea>
    </Card>
  );
}
