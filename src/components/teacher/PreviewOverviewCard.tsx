"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, TrendingUp, AlertTriangle, CheckCircle2 } from "lucide-react";

interface OverviewData {
  stats: {
    total: number;
    submitted: number;
    analyzed: number;
    avgMastery: number;
  };
  weaknessSummary: Array<{ name: string; count: number }>;
  struggleSummary?: Array<{ name: string; count: number }>;
}

interface PreviewOverviewCardProps {
  data: OverviewData | null;
  isLoading: boolean;
}

export function PreviewOverviewCard({ data, isLoading }: PreviewOverviewCardProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="py-5">
              <Skeleton className="h-4 w-20 mb-3" />
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!data) return null;

  const cards = [
    {
      icon: Users,
      label: "预习学生数",
      value: data.stats.total,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      icon: CheckCircle2,
      label: "已提交",
      value: data.stats.submitted,
      sub: `${data.stats.total > 0 ? Math.round((data.stats.submitted / data.stats.total) * 100) : 0}%`,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      icon: TrendingUp,
      label: "平均掌握度",
      value: `${data.stats.avgMastery}%`,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
    {
      icon: AlertTriangle,
      label: "已分析",
      value: data.stats.analyzed,
      sub: data.stats.submitted > 0 ? `${Math.round((data.stats.analyzed / data.stats.submitted) * 100)}%` : "—",
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
  ];

  return (
    <div className="space-y-4">
      {/* 统计卡片 */}
      <div className="grid grid-cols-4 gap-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="py-5">
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-8 h-8 rounded-lg ${card.bg} flex items-center justify-center`}>
                  <card.icon className={`w-4 h-4 ${card.color}`} />
                </div>
                <span className="text-xs text-muted-foreground">{card.label}</span>
              </div>
              <p className="text-2xl font-bold">{card.value}</p>
              {card.sub && (
                <p className="text-xs text-muted-foreground mt-0.5">{card.sub}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 薄弱点 */}
      {data.weaknessSummary.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">常见薄弱点</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.weaknessSummary.map((w) => (
                <div key={w.name} className="flex items-center justify-between">
                  <span className="text-sm">{w.name}</span>
                  <Badge variant="outline" className="text-xs">
                    {w.count} 人
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
