/**
 * 班级设置持久化（单班级场景，存 JSON 文件）
 */

import fs from "fs";
import path from "path";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export interface ClassSettings {
  currentKnowledgeNodeId: string;      // 当前教学进度节点
  publishedPreviewId: string | null;   // 已发布的预习资源节点
}

const SETTINGS_PATH = path.join(process.cwd(), "data", "class-settings.json");

const DEFAULTS: ClassSettings = {
  currentKnowledgeNodeId: "variables",
  publishedPreviewId: null,
};

/**
 * 加载班级设置（含默认值兜底）
 */
export function loadClassSettings(): ClassSettings {
  try {
    const raw = fs.readFileSync(SETTINGS_PATH, "utf-8");
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
}

/**
 * 保存班级设置（部分更新），自动校验节点合法性
 */
export function saveClassSettings(
  updates: Partial<ClassSettings>
): ClassSettings {
  const current = loadClassSettings();
  const merged = { ...current, ...updates };

  // 校验 currentKnowledgeNodeId 存在于知识图谱
  if (updates.currentKnowledgeNodeId) {
    const graph = loadKnowledgeGraph();
    const exists = graph.nodes.some(
      (n) => n.id === updates.currentKnowledgeNodeId
    );
    if (!exists) {
      throw new Error(
        `知识点 "${updates.currentKnowledgeNodeId}" 不存在于知识图谱中`
      );
    }
  }

  // 原子写入：先写临时文件再改名
  const tmpPath = SETTINGS_PATH + ".tmp";
  fs.writeFileSync(tmpPath, JSON.stringify(merged, null, 2), "utf-8");
  fs.renameSync(tmpPath, SETTINGS_PATH);

  return merged;
}
