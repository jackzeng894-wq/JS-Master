"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Star, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface ScoreData {
  innovation: number;
  practicality: number;
  completeness: number;
  difficulty: number;
  note?: string;
}

interface ProjectReviewCardProps {
  projectId: string;
  aiReview: ScoreData | null;
  existingReview: ScoreData | null;
  existingFeedback: string | null;
  studentName?: string;
  onFeedbackGenerated?: (feedback: string) => void;
}

const DIMS = [
  { key: "innovation", label: "创新性", desc: "解决方案的新颖程度" },
  { key: "practicality", label: "实用性", desc: "代码可运行和可维护" },
  { key: "completeness", label: "完整性", desc: "功能实现和边界处理" },
  { key: "difficulty", label: "难度", desc: "技术挑战程度" },
] as const;

export function ProjectReviewCard({
  projectId,
  aiReview,
  existingReview,
  existingFeedback,
  studentName,
  onFeedbackGenerated,
}: ProjectReviewCardProps) {
  const [scores, setScores] = useState<ScoreData>({
    innovation: existingReview?.innovation ?? aiReview?.innovation ?? 70,
    practicality: existingReview?.practicality ?? aiReview?.practicality ?? 70,
    completeness: existingReview?.completeness ?? aiReview?.completeness ?? 70,
    difficulty: existingReview?.difficulty ?? aiReview?.difficulty ?? 70,
    note: existingReview?.note ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState(existingFeedback);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/teacher/projects/${projectId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scores),
      });
      if (res.ok) {
        toast.success("评分已保存");
      }
    } catch {
      toast.error("保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateFeedback = async () => {
    setGenerating(true);
    try {
      const res = await fetch(`/api/teacher/projects/${projectId}/feedback`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        setFeedback(data.feedback);
        onFeedbackGenerated?.(data.feedback);
        toast.success("综合评价已生成");
      }
    } catch {
      toast.error("生成失败");
    } finally {
      setGenerating(false);
    }
  };

  const avgScore = Math.round(
    (scores.innovation + scores.practicality + scores.completeness + scores.difficulty) / 4
  );

  return (
    <div className="space-y-4">
      {/* AI 初评对比 */}
      {aiReview && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500" />
              AI 初评参考
              {studentName && <span className="text-muted-foreground">— {studentName}</span>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-4 gap-3 mb-3">
              {DIMS.map((dim) => (
                <div key={dim.key} className="text-center p-2 bg-muted rounded-lg">
                  <div className="text-xs text-muted-foreground">{dim.label}</div>
                  <div className="text-lg font-bold text-indigo-600">
                    {(aiReview as any)[dim.key] ?? 0}
                  </div>
                </div>
              ))}
            </div>
            {aiReview.note && (
              <p className="text-xs text-muted-foreground">{aiReview.note}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* 教师评分 */}
      {!existingFeedback && (
        <Card className="border-amber-200">
          <CardHeader>
            <CardTitle className="text-sm">教师评分</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {DIMS.map((dim) => (
              <div key={dim.key}>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">{dim.label}</label>
                  <span className="text-sm font-bold text-indigo-600 w-8 text-right">
                    {(scores as any)[dim.key]}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-1">{dim.desc}</p>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={(scores as any)[dim.key]}
                  onChange={(e) =>
                    setScores((prev) => ({
                      ...prev,
                      [dim.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full"
                />
              </div>
            ))}

            <div className="flex items-center justify-between pt-3 border-t">
              <div>
                <div className="text-2xl font-bold text-indigo-600">{avgScore}</div>
                <div className="text-xs text-muted-foreground">综合均分</div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "保存评分"}
                </Button>
                <Button
                  size="sm"
                  onClick={handleGenerateFeedback}
                  disabled={generating || !!existingFeedback}
                  className="gap-1.5"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  生成反馈
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 已生成反馈 */}
      {feedback && (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              综合评价反馈
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-4 gap-3 mb-4">
              {DIMS.map((dim) => (
                <div key={dim.key} className="text-center p-2 bg-white dark:bg-slate-800 rounded-lg">
                  <div className="text-xs text-muted-foreground">{dim.label}</div>
                  <div className="text-lg font-bold text-emerald-600">
                    {(scores as any)[dim.key]}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-sm whitespace-pre-wrap leading-relaxed">{feedback}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
