"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { RadarChart } from "echarts/charts";
import { TooltipComponent, LegendComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([RadarChart, TooltipComponent, LegendComponent, CanvasRenderer]);

const DIM_LABELS: Record<string, string> = {
  syntax: "语法基础",
  thinking: "编程思维",
  engineering: "工程素养",
  breadth: "知识面广度",
  depth: "理解深度",
  attitude: "学习态度",
};

interface EChartsRadarProps {
  /** 学生各维度分数 {syntax: 70, thinking: 60, ...} */
  studentScores: Record<string, number | null>;
  /** 班级均值（可选）*/
  classAvg?: Record<string, number>;
  /** 学生名称 */
  studentName?: string;
}

export function EChartsRadar({
  studentScores,
  classAvg,
  studentName,
}: EChartsRadarProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;

    if (!instanceRef.current) {
      instanceRef.current = echarts.init(chartRef.current);
    }
    const chart = instanceRef.current;

    const dims = Object.keys(DIM_LABELS);
    const dimNames = dims.map((d) => DIM_LABELS[d]);
    const studentData = dims.map((d) => studentScores[d] ?? 0);
    const avgData = classAvg ? dims.map((d) => classAvg[d] ?? 0) : undefined;

    const option: any = {
      tooltip: {
        trigger: "item",
      },
      legend: {
        data: [
          studentName || "学生",
          ...(avgData ? ["班级均值"] : []),
        ],
        bottom: 0,
        textStyle: { fontSize: 10 },
      },
      radar: {
        center: ["50%", "48%"],
        radius: "65%",
        indicator: dimNames.map((name) => ({
          name,
          max: 100,
        })),
        axisName: {
          fontSize: 10,
        },
      },
      series: [
        {
          type: "radar",
          data: [
            {
              value: studentData,
              name: studentName || "学生",
              areaStyle: { color: "rgba(99, 102, 241, 0.15)" },
              lineStyle: { color: "#6366F1", width: 2 },
              itemStyle: { color: "#6366F1" },
            },
            ...(avgData
              ? [
                  {
                    value: avgData,
                    name: "班级均值",
                    areaStyle: { color: "rgba(203, 213, 225, 0.2)" },
                    lineStyle: { color: "#94A3B8", width: 1.5, type: "dashed" as const },
                    itemStyle: { color: "#94A3B8" },
                  },
                ]
              : []),
          ],
        },
      ],
    };

    chart.setOption(option, true);

    const handleResize = () => chart.resize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [studentScores, classAvg, studentName]);

  return (
    <div
      ref={chartRef}
      className="w-full"
      style={{ minHeight: 280 }}
    />
  );
}
