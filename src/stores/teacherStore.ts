import { create } from "zustand";
import { apiGet } from "@/lib/api";

/**
 * Teacher Store — 教师端状态管理
 *
 * 🏗️ 重构说明（决赛季）：
 * 当前 Store 包含数据获取逻辑（fetchStats、fetchStudents 等 async actions），
 * 而 studentStore.ts 的 API 调用在组件中。模式不统一。
 *
 * 建议：将数据获取逻辑迁移至组件层，使用 React Query / SWR pattern
 * （内置缓存、re-fetch、loading 状态），Store 只保留纯状态 + 选择器。
 *
 * @see studentStore.ts — 对比参考（API 调用在组件中）
 */

interface StudentSummary {
  id: string;
  name: string;
  level: string;
  progress: number;
  lastActive: string;
  weakPoints: string[];
  status: "active" | "warning" | "danger";
}

interface HeatmapItem {
  nodeId: string;
  nodeName: string;
  level: string;
  category: string;
  avgScore: number | null;
  studentCount: number;
}

interface ClassStats {
  totalStudents: number;
  activeStudents: number;
  totalResources: number;
  warningCount: number;
}

interface TeacherState {
  stats: ClassStats;
  students: StudentSummary[];
  heatmapData: HeatmapItem[];
  selectedStudentId: string | null;
  isLoading: boolean;
  error: string | null;

  // 班级设置
  classSettings: { currentKnowledgeNodeId: string; publishedPreviewId: string | null };
  // 预习总览
  previewOverview: {
    stats: { total: number; submitted: number; analyzed: number; avgMastery: number };
    weaknessSummary: Array<{ name: string; count: number }>;
    students: Array<{ sessionId: string; userId: string; userName: string; nodeId: string; tier: string; status: string; masteryEstimate: number | null }>;
  } | null;

  setStats: (stats: ClassStats) => void;
  setStudents: (students: StudentSummary[]) => void;
  setHeatmapData: (data: HeatmapItem[]) => void;
  setSelectedStudent: (id: string | null) => void;

  fetchStats: () => Promise<void>;
  fetchStudents: () => Promise<void>;
  fetchHeatmap: () => Promise<void>;
  fetchAll: () => Promise<void>;
  fetchSettings: () => Promise<void>;
  updateSettings: (nodeId: string) => Promise<void>;
  publishPreview: (nodeId: string) => Promise<void>;
  fetchPreviewOverview: (nodeId: string) => Promise<void>;
}

export const useTeacherStore = create<TeacherState>()((set, get) => ({
  stats: {
    totalStudents: 0,
    activeStudents: 0,
    totalResources: 0,
    warningCount: 0,
  },
  students: [],
  heatmapData: [],
  selectedStudentId: null,
  isLoading: false,
  error: null,
  classSettings: { currentKnowledgeNodeId: "variables", publishedPreviewId: null },
  previewOverview: null,

  setStats: (stats) => set({ stats }),
  setStudents: (students) => set({ students }),
  setHeatmapData: (data) => set({ heatmapData: data }),
  setSelectedStudent: (id) => set({ selectedStudentId: id }),

  /** @deprecated 数据获取逻辑请迁移至组件层，Store 只保留纯状态 — 见顶部重构说明 */
  fetchStats: async () => {
    try {
      const data = await apiGet<ClassStats>("/teacher/stats");
      set({ stats: data, error: null });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  fetchStudents: async () => {
    try {
      const data = await apiGet<StudentSummary[]>("/teacher/students");
      set({ students: data, error: null });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  fetchHeatmap: async () => {
    try {
      const data = await apiGet<{ heatmap: HeatmapItem[] }>("/teacher/heatmap");
      set({ heatmapData: data.heatmap, error: null });
    } catch (e) {
      set({ error: String(e) });
    }
  },

  fetchAll: async () => {
    set({ isLoading: true, error: null });
    try {
      await Promise.all([get().fetchStats(), get().fetchStudents(), get().fetchHeatmap()]);
    } catch {
      // Individual fetches already set error
    } finally {
      set({ isLoading: false });
    }
  },

  fetchSettings: async () => {
    try {
      const data = await apiGet<{ currentKnowledgeNodeId: string; publishedPreviewId: string | null }>("/teacher/settings");
      set({ classSettings: data });
    } catch (e) {
      console.error("获取班级设置失败:", e);
    }
  },

  updateSettings: async (nodeId: string) => {
    try {
      const res = await fetch("/api/teacher/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentKnowledgeNodeId: nodeId }),
      });
      if (res.ok) {
        const data = await res.json();
        set({ classSettings: data });
      }
    } catch (e) {
      console.error("更新班级设置失败:", e);
    }
  },

  publishPreview: async (nodeId: string) => {
    try {
      const res = await fetch("/api/teacher/preview/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId }),
      });
      if (res.ok) {
        set((state) => ({
          classSettings: { ...state.classSettings, publishedPreviewId: nodeId },
        }));
      }
    } catch (e) {
      console.error("发布失败:", e);
    }
  },

  fetchPreviewOverview: async (nodeId: string) => {
    try {
      const url = `/api/teacher/preview/overview?nodeId=${encodeURIComponent(nodeId)}`;
      const data = await apiGet<TeacherState["previewOverview"]>(url.replace("/api", ""));
      set({ previewOverview: data });
    } catch (e) {
      console.error("获取预习总览失败:", e);
    }
  },
}));
