"use client";

import { useEffect, useRef, useCallback, useMemo } from "react";
import * as echarts from "echarts/core";
import { GraphChart } from "echarts/charts";
import {
  TooltipComponent,
  LegendComponent,
  GraphicComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  GraphChart,
  TooltipComponent,
  LegendComponent,
  GraphicComponent,
  CanvasRenderer,
]);

// ============================================================
// 类型
// ============================================================

interface GraphNodeData {
  id: string;
  name: string;
  level: string;
  category: string;
  score: number | null;
  isLocked: boolean;
  isRecommended: boolean;
  isMastered: boolean;
  isCurrentProgress: boolean;
  isPublished: boolean;
  orderIndex?: number;
  prerequisites?: string[];
}

interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  isLocked?: boolean;
}

interface EChartsKnowledgeGraphProps {
  nodes: GraphNodeData[];
  edges: GraphEdge[];
  onNodeClick: (node: GraphNodeData) => void;
}

// ============================================================
// 色板 & 尺寸常量
// ============================================================

/** 难度层级颜色 — 用于节点底色与背景分区 */
const LEVEL_COLORS: Record<string, { fill: string; stroke: string; bg: string }> = {
  beginner:     { fill: "#10B981", stroke: "#059669", bg: "rgba(16, 185, 129, 0.04)" },
  intermediate: { fill: "#F59E0B", stroke: "#D97706", bg: "rgba(245, 158, 11, 0.04)" },
  advanced:     { fill: "#EF4444", stroke: "#DC2626", bg: "rgba(239, 68, 68, 0.04)" },
};

/** 掌握度颜色 */
const SCORE_COLORS = {
  mastered:   { fill: "#10B981", stroke: "#059669" },  // ≥60 或 已掌握
  learning:   { fill: "#F59E0B", stroke: "#D97706" },  // 40-59
  weak:       { fill: "#EF4444", stroke: "#DC2626" },  // <40
  locked:     { fill: "#E2E8F0", stroke: "#CBD5E1" },
  unlearned:  { fill: "#F1F5F9", stroke: "#CBD5E1" },
};

/** 节点大小 — 按难度层级区分，比旧版大 ~50% */
const NODE_SIZES: Record<string, number> = {
  beginner: 42,
  intermediate: 48,
  advanced: 54,
};

const COORD_MIN = 0;
const COORD_MAX = 1000;

// ============================================================
// 层次布局引擎
// ============================================================

/**
 * 计算每个节点的拓扑深度（最长前置链长度）。
 * 无前置 → depth 0；有前置 → 1 + max(前置深度)。
 */
function computeDepths(
  nodes: GraphNodeData[],
  edges: GraphEdge[]
): Map<string, number> {
  const depths = new Map<string, number>();
  const nodeIds = new Set(nodes.map((n) => n.id));

  function getDepth(id: string, visited: Set<string>): number {
    if (depths.has(id)) return depths.get(id)!;
    if (visited.has(id)) return 0; // 环保护
    visited.add(id);

    const prereqs = edges
      .filter((e) => e.to === id)
      .map((e) => e.from)
      .filter((from) => nodeIds.has(from));

    if (prereqs.length === 0) {
      depths.set(id, 0);
      return 0;
    }

    const maxPrereq = Math.max(
      ...prereqs.map((p) => getDepth(p, new Set(visited)))
    );
    const depth = maxPrereq + 1;
    depths.set(id, depth);
    return depth;
  }

  for (const node of nodes) {
    getDepth(node.id, new Set());
  }

  return depths;
}

/**
 * 使用 barycenter 启发式排序层内节点以最小化边交叉。
 * 对每层节点，按其前置节点（前一层）的平均 X 排序。
 */
function computePositions(
  nodes: GraphNodeData[],
  edges: GraphEdge[]
): Map<string, { x: number; y: number }> {
  const depths = computeDepths(nodes, edges);
  const maxDepth = Math.max(...Array.from(depths.values()), 0);

  // 按 depth 分组
  const layers = new Map<number, GraphNodeData[]>();
  for (const node of nodes) {
    const d = depths.get(node.id) ?? 0;
    if (!layers.has(d)) layers.set(d, []);
    layers.get(d)!.push(node);
  }

  // 存储已分配的 X 坐标（供下一层 barycenter 计算）
  const nodeX = new Map<string, number>();
  const positions = new Map<string, { x: number; y: number }>();

  for (let depth = 0; depth <= maxDepth; depth++) {
    const layerNodes = layers.get(depth) || [];
    if (layerNodes.length === 0) continue;

    const count = layerNodes.length;

    // 计算 Y：depth 越高越靠下，留出边距
    const y =
      maxDepth === 0
        ? COORD_MAX / 2
        : COORD_MIN +
          80 +
          (depth / maxDepth) * (COORD_MAX - 160);

    if (count === 1) {
      // 单节点 → 居中
      const x = COORD_MAX / 2;
      positions.set(layerNodes[0].id, { x, y });
      nodeX.set(layerNodes[0].id, x);
      continue;
    }

    // Barycenter 排序：按前置节点的平均 X 排序
    const scored = layerNodes.map((node) => {
      const prereqs = edges
        .filter((e) => e.to === node.id)
        .map((e) => e.from);
      const prereqXValues = prereqs
        .map((p) => nodeX.get(p))
        .filter((v): v is number => v !== undefined);
      const barycenter =
        prereqXValues.length > 0
          ? prereqXValues.reduce((a, b) => a + b, 0) / prereqXValues.length
          : // 无前置 → 用 orderIndex 兜底
            (node.orderIndex ?? count / 2);
      return { node, barycenter };
    });

    // 按 barycenter 排序
    scored.sort((a, b) => a.barycenter - b.barycenter);

    // 在 X 轴上均匀分布（留边距避免贴边）
    const xStart = 120;
    const xEnd = COORD_MAX - 120;
    const spacing = count > 1 ? (xEnd - xStart) / (count - 1) : 0;

    for (let i = 0; i < scored.length; i++) {
      const x = xStart + i * spacing;
      positions.set(scored[i].node.id, { x, y });
      nodeX.set(scored[i].node.id, x);
    }
  }

  return positions;
}

// ============================================================
// ECharts 组件
// ============================================================

export function EChartsKnowledgeGraph({
  nodes,
  edges,
  onNodeClick,
}: EChartsKnowledgeGraphProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const isInitializedRef = useRef(false);

  // 用 ref 持有最新 onClick，避免 useEffect 依赖变化
  const onNodeClickRef = useRef(onNodeClick);
  onNodeClickRef.current = onNodeClick;

  // 计算层次布局位置（只在 nodes/edges 变化时重算）
  const positions = useMemo(
    () => computePositions(nodes, edges),
    [nodes, edges]
  );

  // 图表初始化 + click 事件注册（仅一次）
  useEffect(() => {
    if (!chartRef.current) return;

    if (!instanceRef.current) {
      instanceRef.current = echarts.init(chartRef.current, undefined, {
        devicePixelRatio: window.devicePixelRatio || 1,
      });
    }
    const chart = instanceRef.current;

    chart.off("click");
    chart.on("click", (params: any) => {
      if (params.dataType === "node" && params.data?._raw) {
        onNodeClickRef.current(params.data._raw as GraphNodeData);
      }
    });

    const handleResize = () => {
      chart.resize();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // ==========================================================
  // 构建 ECharts option
  // ==========================================================
  const buildOption = useCallback(() => {
    if (nodes.length === 0) return;

    const chart = instanceRef.current;
    if (!chart) return;

    // ---- 节点数据 ----
    const graphNodes = nodes.map((n) => {
      const pos = positions.get(n.id) || { x: COORD_MAX / 2, y: COORD_MAX / 2 };
      const levelCfg = LEVEL_COLORS[n.level] || LEVEL_COLORS.beginner;
      const size = NODE_SIZES[n.level] || 42;

      // 颜色决策
      let fillColor = SCORE_COLORS.unlearned.fill;
      let strokeColor = SCORE_COLORS.unlearned.stroke;
      let borderWidth = 1.5;
      let shadowBlur = 0;
      let shadowColor = "transparent";

      if (n.isLocked) {
        fillColor = SCORE_COLORS.locked.fill;
        strokeColor = SCORE_COLORS.locked.stroke;
        borderWidth = 1;
      } else if (n.isMastered) {
        fillColor = SCORE_COLORS.mastered.fill;
        strokeColor = SCORE_COLORS.mastered.stroke;
      } else if (n.score !== null && n.score >= 60) {
        fillColor = SCORE_COLORS.mastered.fill;
        strokeColor = SCORE_COLORS.mastered.stroke;
      } else if (n.score !== null && n.score >= 40) {
        fillColor = SCORE_COLORS.learning.fill;
        strokeColor = SCORE_COLORS.learning.stroke;
      } else if (n.score !== null && n.score < 40) {
        fillColor = SCORE_COLORS.weak.fill;
        strokeColor = SCORE_COLORS.weak.stroke;
      }

      // 高亮状态覆盖
      if (n.isCurrentProgress || n.isPublished) {
        strokeColor = "#6366F1";
        borderWidth = 3.5;
        shadowBlur = 14;
        shadowColor = "rgba(99, 102, 241, 0.45)";
      }
      if (n.isRecommended) {
        strokeColor = "#F59E0B";
        borderWidth = 3;
        shadowBlur = 16;
        shadowColor = "rgba(245, 158, 11, 0.55)";
      }

      // 标签：节点名 + 分数/状态
      const statusEmoji = n.isLocked
        ? "🔒"
        : n.isMastered
          ? "✅"
          : n.score !== null && n.score >= 60
            ? "📘"
            : n.score !== null && n.score < 40
              ? "⚠️"
              : "";
      const scoreText =
        n.score !== null ? `${n.score}%` : n.isLocked ? "未解锁" : "未学";
      const label = `${n.name}\n${statusEmoji} ${scoreText}`;

      return {
        id: n.id,
        name: n.name,
        x: pos.x,
        y: pos.y,
        symbolSize: size,
        itemStyle: {
          color: fillColor,
          borderColor: strokeColor,
          borderWidth,
          shadowBlur,
          shadowColor,
          borderRadius: 4,
        },
        label: {
          show: true,
          formatter: label,
          fontSize: 12,
          fontWeight: 500,
          lineHeight: 16,
          color: n.isLocked ? "#94A3B8" : "#1E293B",
          position: "bottom",
          distance: 8,
        },
        // 难度级分类（用于图例色块）
        category:
          n.level === "beginner" ? 0 : n.level === "intermediate" ? 1 : 2,
        _raw: n,
      };
    });

    // ---- 边数据 ----
    const graphLinks = edges.map((e) => ({
      source: e.from,
      target: e.to,
      lineStyle: {
        color: e.isLocked ? "#CBD5E1" : "#94A3B8",
        width: e.isLocked ? 0.8 : 1.8,
        opacity: e.isLocked ? 0.25 : 0.55,
        curveness: 0.22,
      },
    }));

    // ---- ECharts Option ----
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const option: any = {
      tooltip: {
        trigger: "item",
        backgroundColor: "#fff",
        borderColor: "#E2E8F0",
        borderWidth: 1,
        padding: [12, 16],
        textStyle: {
          color: "#1E293B",
          fontSize: 13,
        },
        formatter: (params: any) => {
          if (params.dataType === "edge") return "";
          const d = params.data?._raw as GraphNodeData | undefined;
          if (!d) return params.name;

          const scoreText =
            d.score !== null
              ? `<span style="font-weight:700;font-size:18px;">${d.score}%</span>`
              : "未学习";
          const levelText =
            d.level === "beginner"
              ? "入门"
              : d.level === "intermediate"
                ? "进阶"
                : "高级";
          const badges: string[] = [];
          if (d.isLocked) badges.push("🔒 未解锁");
          if (d.isRecommended) badges.push("⭐ 推荐学习");
          if (d.isPublished) badges.push("📖 当前教学进度");
          if (d.isMastered) badges.push("✅ 已掌握");

          return `
            <div style="min-width:160px;">
              <div style="font-weight:700;font-size:15px;margin-bottom:6px;">${d.name}</div>
              <div style="color:#64748B;margin-bottom:4px;">${d.category} · ${levelText}</div>
              <div style="margin-bottom:6px;">掌握度：${scoreText}</div>
              ${
                badges.length > 0
                  ? `<div style="display:flex;flex-wrap:wrap;gap:4px;border-top:1px solid #E2E8F0;padding-top:6px;">${badges.map((b) => `<span style="background:#F1F5F9;padding:2px 6px;border-radius:4px;font-size:12px;">${b}</span>`).join("")}</div>`
                  : ""
              }
            </div>`;
        },
      },
      legend: {
        data: ["入门", "进阶", "高级"],
        bottom: 8,
        textStyle: { fontSize: 12, color: "#64748B" },
        itemWidth: 14,
        itemHeight: 14,
        itemGap: 24,
      },
      series: [
        {
          type: "graph",
          layout: "none", // ← 使用预计算位置，关闭力导向
          roam: true,
          draggable: true,
          scaleLimit: { min: 0.4, max: 3 },
          edgeSymbol: ["none", "arrow"], // 边末端箭头 → 指向依赖
          edgeSymbolSize: [0, 10],
          data: graphNodes,
          links: graphLinks,
          categories: [
            { name: "入门", itemStyle: { color: LEVEL_COLORS.beginner.fill } },
            {
              name: "进阶",
              itemStyle: { color: LEVEL_COLORS.intermediate.fill },
            },
            { name: "高级", itemStyle: { color: LEVEL_COLORS.advanced.fill } },
          ],
          emphasis: {
            focus: "adjacency",
            scale: 1.15,
            itemStyle: {
              borderWidth: 3,
              borderColor: "#6366F1",
              shadowBlur: 20,
              shadowColor: "rgba(99, 102, 241, 0.5)",
            },
            lineStyle: { width: 2.5, opacity: 0.9 },
            label: { fontWeight: 700, fontSize: 13 },
          },
          blur: {
            itemStyle: { opacity: 0.2 },
            lineStyle: { opacity: 0.05 },
            label: { opacity: 0.2 },
          },
          lineStyle: {
            color: "#94A3B8",
            curveness: 0.22,
            opacity: 0.5,
            width: 1.5,
          },
        },
      ],
    };

    // 首次全量渲染，后续增量合并
    chart.setOption(option, !isInitializedRef.current);
    isInitializedRef.current = true;
  }, [nodes, edges, positions]);

  useEffect(() => {
    buildOption();
  }, [buildOption]);

  return (
    <div
      ref={chartRef}
      className="w-full h-full"
      style={{ minHeight: 500 }}
    />
  );
}
