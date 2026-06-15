"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { HeatmapChart } from "echarts/charts";
import {
  TooltipComponent,
  VisualMapComponent,
  GridComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([HeatmapChart, TooltipComponent, VisualMapComponent, GridComponent, CanvasRenderer]);

interface HeatmapItem {
  nodeId: string;
  nodeName: string;
  level: string;
  category: string;
  avgScore: number | null;
  studentCount: number;
}

interface EChartsHeatmapProps {
  data: HeatmapItem[];
}

export function EChartsHeatmap({ data }: EChartsHeatmapProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!chartRef.current || data.length === 0) return;

    if (!instanceRef.current) {
      instanceRef.current = echarts.init(chartRef.current);
    }
    const chart = instanceRef.current;

    // 按类别和级别分组
    const categories: string[] = [];
    data.forEach((d) => { if (!categories.includes(d.category)) categories.push(d.category); });
    const sorted = [...data].sort((a, b) => {
      const ci = categories.indexOf(a.category) - categories.indexOf(b.category);
      if (ci !== 0) return ci;
      const levelOrder = { beginner: 0, intermediate: 1, advanced: 2 };
      return levelOrder[a.level as keyof typeof levelOrder] - levelOrder[b.level as keyof typeof levelOrder];
    });

    const xAxisData = sorted.map((d) => d.nodeName);
    const yAxisData = ["初级", "中级", "高级"];
    const heatmapData: Array<[number, number, number]> = [];

    sorted.forEach((item, xIdx) => {
      const yIdx = item.level === "beginner" ? 0 : item.level === "intermediate" ? 1 : 2;
      heatmapData.push([xIdx, yIdx, item.avgScore ?? 0]);
    });

    const option: any = {
      tooltip: {
        position: "top",
        formatter: (params: any) => {
          const idx = params.data[0];
          const item = sorted[idx];
          if (!item) return "";
          const scoreText = item.avgScore !== null ? `${item.avgScore}分` : "无数据";
          return `<strong>${item.nodeName}</strong><br/>
            ${item.category} · ${item.level === "beginner" ? "初级" : item.level === "intermediate" ? "中级" : "高级"}<br/>
            班级均分: ${scoreText}<br/>
            学生数: ${item.studentCount}`;
        },
      },
      grid: {
        left: 60,
        top: 10,
        right: 40,
        bottom: 80,
      },
      xAxis: {
        type: "category",
        data: xAxisData,
        splitArea: { show: true },
        axisLabel: {
          rotate: 45,
          fontSize: 10,
          interval: 0,
        },
      },
      yAxis: {
        type: "category",
        data: yAxisData,
        splitArea: { show: true },
        axisLabel: { fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: 100,
        calculable: true,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        inRange: {
          color: ["#FEE2E2", "#FEF3C7", "#D1FAE5", "#A7F3D0", "#34D399"],
        },
        text: ["100", "0"],
        textStyle: { fontSize: 10 },
      },
      series: [
        {
          type: "heatmap",
          data: heatmapData,
          label: {
            show: true,
            fontSize: 10,
            formatter: (params: any) => {
              const val = params.data[2];
              return val > 0 ? String(val) : "";
            },
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: "rgba(0, 0, 0, 0.3)",
            },
          },
        },
      ],
    };

    chart.setOption(option, true);

    const handleResize = () => chart.resize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [data]);

  return (
    <div
      ref={chartRef}
      className="w-full"
      style={{ minHeight: 250 }}
    />
  );
}
