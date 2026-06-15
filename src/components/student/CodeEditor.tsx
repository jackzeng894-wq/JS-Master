"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface MarkedLine {
  line: number;
  snippet: string;
  reason: string;
  resolved: boolean;
}

interface CodeEditorProps {
  initialCode?: string;
  language?: string;
  readOnly?: boolean;
  onCodeChange?: (code: string) => void;
  onMarkLine?: (line: number, snippet: string, reason: string) => void;
  markedLines?: MarkedLine[];
}

export function CodeEditor({
  initialCode = "",
  language = "javascript",
  readOnly = false,
  onCodeChange,
  onMarkLine,
  markedLines = [],
}: CodeEditorProps) {
  const [code, setCode] = useState(initialCode);
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [markReason, setMarkReason] = useState("");

  const lines = code.split("\n");
  const markedLineNumbers = new Set(markedLines.map((m) => m.line));

  const handleLineSelect = (lineNum: number) => {
    if (readOnly) return;
    setSelectedLine(selectedLine === lineNum ? null : lineNum);
    setMarkReason("");
  };

  const handleMark = () => {
    if (selectedLine === null || !onMarkLine) return;
    const snippet = lines[selectedLine]?.trim() || "";
    onMarkLine(selectedLine, snippet, markReason || "看不懂这段代码");
    setSelectedLine(null);
    setMarkReason("");
  };

  const handleCodeChange = (value: string) => {
    setCode(value);
    onCodeChange?.(value);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/30">
        <Badge variant="outline" className="text-[10px]">
          {language.toUpperCase()}
        </Badge>
        <Badge variant="outline" className="text-[10px]">
          {lines.length} 行
        </Badge>
        <div className="flex-1" />
        {selectedLine !== null && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              第 {selectedLine + 1} 行
            </span>
            <input
              className="text-xs border rounded px-2 py-0.5 w-40"
              placeholder="为什么不懂？"
              value={markReason}
              onChange={(e) => setMarkReason(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleMark()}
            />
            <Button size="sm" className="text-xs h-6" onClick={handleMark}>
              标记不懂
            </Button>
          </div>
        )}
      </div>

      {/* Code area */}
      <div className="flex-1 overflow-auto bg-slate-900 text-slate-100 font-mono text-sm">
        {readOnly ? (
          <div className="flex">
            {/* Line numbers */}
            <div className="flex-shrink-0 text-right text-slate-500 select-none py-2 px-3 border-r border-slate-700">
              {lines.map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    "text-xs leading-6",
                    markedLineNumbers.has(i) && "bg-red-500/20 text-red-400"
                  )}
                >
                  {i + 1}
                </div>
              ))}
            </div>
            {/* Code display */}
            <pre className="flex-1 py-2 px-4 whitespace-pre-wrap break-all text-xs leading-6">
              <code>{code}</code>
            </pre>
          </div>
        ) : (
          <textarea
            value={code}
            onChange={(e) => handleCodeChange(e.target.value)}
            onClick={(e) => {
              const textarea = e.currentTarget;
              const lineHeight = 24;
              const scrollTop = textarea.scrollTop;
              const clickY = e.clientY - textarea.getBoundingClientRect().top + scrollTop;
              const lineNum = Math.floor(clickY / lineHeight);
              handleLineSelect(lineNum);
            }}
            className="w-full h-full bg-slate-900 text-slate-100 p-4 resize-none focus:outline-none text-xs leading-6 font-mono"
            spellCheck={false}
            placeholder="// 在这里编写 JavaScript 代码..."
          />
        )}
      </div>

      {/* Marked lines summary */}
      {markedLines.length > 0 && (
        <div className="border-t bg-red-50 px-3 py-2 max-h-32 overflow-y-auto">
          <p className="text-xs font-medium text-red-700 mb-1">
            已标记 {markedLines.length} 处不懂的代码
          </p>
          {markedLines.map((m, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-red-600">
              <span className="font-mono">L{m.line + 1}</span>
              <code className="bg-red-100 px-1 rounded">{m.snippet.slice(0, 40)}</code>
              {m.resolved && <Badge className="text-[10px] bg-emerald-100 text-emerald-700">已解决</Badge>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
