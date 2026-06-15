/**
 * 知识点静态内容加载器
 * 数据来源：data/knowledge-node-content.json
 */

import fs from "fs";
import path from "path";

export interface NodeContent {
  diagram: string;         // Mermaid 图表描述
  explanation: string;     // 中文文字说明（200-400字）
  codeExample: string;     // JS 代码示例
  realWorldUse?: string;   // 实际应用场景
  commonQnA?: Array<{ question: string; answer: string }>;
}

interface KnowledgeContent {
  nodes: Record<string, NodeContent>;
}

let cached: KnowledgeContent | null = null;

/**
 * 加载全部静态内容（缓存）
 */
export function loadAllContent(): KnowledgeContent {
  if (cached) return cached;
  const filePath = path.join(
    process.cwd(),
    "data",
    "knowledge-node-content.json"
  );
  cached = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  return cached!;
}

/**
 * 获取单个节点的静态内容
 */
export function getNodeContent(nodeId: string): NodeContent | null {
  const all = loadAllContent();
  return all.nodes[nodeId] ?? null;
}

/**
 * 获取所有节点 ID 列表
 */
export function getAllNodeIds(): string[] {
  const all = loadAllContent();
  return Object.keys(all.nodes);
}
