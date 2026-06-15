"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { Bug, Zap, HelpCircle, Loader2, X } from "lucide-react";

interface CodeAssistantProps {
  onClose?: () => void;
}

export function CodeAssistant({ onClose }: CodeAssistantProps) {
  const [code, setCode] = useState("");
  const [action, setAction] = useState<"explain" | "debug" | "optimize">("explain");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAnalyze = async () => {
    if (!code.trim() || loading) return;
    setLoading(true);
    setResult("");

    try {
      const res = await fetch("/api/student/assistant/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, action }),
      });

      if (!res.ok || !res.body) throw new Error("请求失败");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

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
            if (data.type === "token") {
              fullText += data.token;
              setResult(fullText);
            }
          } catch {}
        }
      }
    } catch {
      setResult("分析失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b">
        <div className="flex gap-1">
          {([
            { key: "explain", icon: HelpCircle, label: "解释" },
            { key: "debug", icon: Bug, label: "Debug" },
            { key: "optimize", icon: Zap, label: "优化" },
          ] as const).map((item) => (
            <button
              key={item.key}
              onClick={() => setAction(item.key)}
              className={cn(
                "flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium transition-colors",
                action === item.key
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <item.icon className="w-3 h-3" />
              {item.label}
            </button>
          ))}
        </div>
        {onClose && (
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
            <X className="w-3 h-3" />
          </Button>
        )}
      </div>

      {/* Code input */}
      <div className="p-3">
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="粘贴需要分析的 JavaScript 代码..."
          className="w-full border rounded-lg p-3 text-xs font-mono resize-none h-32 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          spellCheck={false}
        />
        <Button
          size="sm"
          className="w-full mt-2 gap-1.5"
          onClick={handleAnalyze}
          disabled={loading || !code.trim()}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <HelpCircle className="w-3.5 h-3.5" />
          )}
          开始分析
        </Button>
      </div>

      {/* Result */}
      <ScrollArea className="flex-1 px-3 pb-3">
        {result && (
          <div className="prose prose-sm max-w-none whitespace-pre-wrap text-sm leading-relaxed bg-muted rounded-lg p-4">
            {result}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
