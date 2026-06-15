"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Send, Loader2 } from "lucide-react";

interface ReportContent {
  approach: string;    // 实现思路
  keyCode: string;     // 关键代码
  result: string;      // 运行结果
  summary: string;     // 总结收获
}

interface ProjectReportFormProps {
  initial?: Partial<ReportContent>;
  onSubmit: (report: ReportContent) => void;
  isSubmitting?: boolean;
  isReadOnly?: boolean;
}

export function ProjectReportForm({
  initial,
  onSubmit,
  isSubmitting = false,
  isReadOnly = false,
}: ProjectReportFormProps) {
  const [report, setReport] = useState<ReportContent>({
    approach: initial?.approach || "",
    keyCode: initial?.keyCode || "",
    result: initial?.result || "",
    summary: initial?.summary || "",
  });

  const update = (field: keyof ReportContent, value: string) => {
    if (isReadOnly) return;
    setReport((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="space-y-5">
      <h3 className="font-heading font-semibold text-lg">项目报告</h3>

      {/* 1. 实现思路 */}
      <div>
        <label className="text-sm font-medium mb-2 block">
          一、实现思路
        </label>
        <textarea
          value={report.approach}
          onChange={(e) => update("approach", e.target.value)}
          placeholder="描述你解决这个问题的思路、用到的技术方案、选择这些方案的原因..."
          rows={4}
          readOnly={isReadOnly}
          className="w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200"
        />
      </div>

      {/* 2. 关键代码 */}
      <div>
        <label className="text-sm font-medium mb-2 block">
          二、关键代码
        </label>
        <textarea
          value={report.keyCode}
          onChange={(e) => update("keyCode", e.target.value)}
          placeholder="粘贴项目中最关键/最有代表性的代码片段，附上注释说明..."
          rows={6}
          readOnly={isReadOnly}
          className="w-full border rounded-lg p-3 text-sm font-mono resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200"
          spellCheck={false}
        />
      </div>

      {/* 3. 运行结果 */}
      <div>
        <label className="text-sm font-medium mb-2 block">
          三、运行结果
        </label>
        <textarea
          value={report.result}
          onChange={(e) => update("result", e.target.value)}
          placeholder="描述程序的运行效果、是否达到了预期、有哪些意外的发现..."
          rows={3}
          readOnly={isReadOnly}
          className="w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200"
        />
      </div>

      {/* 4. 总结收获 */}
      <div>
        <label className="text-sm font-medium mb-2 block">
          四、总结收获
        </label>
        <textarea
          value={report.summary}
          onChange={(e) => update("summary", e.target.value)}
          placeholder="这次项目学到了什么？遇到了什么困难、如何解决的？有什么感悟..."
          rows={4}
          readOnly={isReadOnly}
          className="w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200"
        />
      </div>

      {!isReadOnly && (
        <Button
          className="w-full gap-1.5"
          onClick={() => onSubmit(report)}
          disabled={
            isSubmitting ||
            !report.approach.trim() ||
            !report.summary.trim()
          }
        >
          {isSubmitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          提交项目报告
        </Button>
      )}
    </div>
  );
}
