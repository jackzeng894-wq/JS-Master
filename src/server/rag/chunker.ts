/**
 * 文本分块器
 *
 * 将知识节点的 explanation / codeExample / diagram 拆分为可检索的小块，
 * 每块约 300 个中文字符，块间 50 字符重叠以保持上下文连贯。
 */

import { loadAllContent, getNodeContent } from "@/server/knowledge/content";
import { loadKnowledgeGraph } from "@/server/knowledge/graph";

export interface Chunk {
  /** 唯一 ID */
  id: string;
  /** 源知识点 ID */
  nodeId: string;
  /** 知识点中文名 */
  nodeName: string;
  /** 内容字段名 */
  field: "explanation" | "codeExample" | "diagram";
  /** 块序号（0-based） */
  chunkIndex: number;
  /** 块文本内容 */
  text: string;
}

/** 分块参数 */
const CHUNK_SIZE = 300; // 中文字符数
const CHUNK_OVERLAP = 50;

/**
 * 构建节点 ID → 中文名映射
 */
function buildNameMap(): Record<string, string> {
  const graph = loadKnowledgeGraph();
  const map: Record<string, string> = {};
  for (const node of graph.nodes) {
    map[node.id] = node.name;
  }
  return map;
}

/**
 * 将一段文本按字符数分块（中文友好）
 */
function splitText(
  text: string,
  nodeId: string,
  nodeName: string,
  field: Chunk["field"]
): Chunk[] {
  if (!text || text.trim().length === 0) return [];

  const chunks: Chunk[] = [];
  let start = 0;
  let index = 0;

  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    const chunkText = text.slice(start, end).trim();
    if (chunkText.length > 0) {
      chunks.push({
        id: `${nodeId}-${field}-${index}`,
        nodeId,
        nodeName,
        field,
        chunkIndex: index,
        text: chunkText,
      });
      index++;
    }
    start += CHUNK_SIZE - CHUNK_OVERLAP;
  }

  return chunks;
}

/**
 * 对所有已加载的知识节点内容进行分块
 */
export function chunkAllNodes(): Chunk[] {
  const allContent = loadAllContent();
  const nameMap = buildNameMap();
  const allChunks: Chunk[] = [];

  for (const [nodeId, content] of Object.entries(allContent.nodes)) {
    const nodeName = nameMap[nodeId] || nodeId;

    if (content.explanation) {
      allChunks.push(
        ...splitText(content.explanation, nodeId, nodeName, "explanation")
      );
    }
    if (content.codeExample) {
      allChunks.push(
        ...splitText(content.codeExample, nodeId, nodeName, "codeExample")
      );
    }
    if (content.diagram && content.diagram.trim().length > 0) {
      allChunks.push({
        id: `${nodeId}-diagram-0`,
        nodeId,
        nodeName,
        field: "diagram",
        chunkIndex: 0,
        text: content.diagram.trim(),
      });
    }
  }

  return allChunks;
}

/**
 * 对单个知识节点的内容进行分块（用于增量更新）
 */
export function chunkSingleNode(nodeId: string): Chunk[] {
  const content = getNodeContent(nodeId);
  if (!content) return [];

  const nameMap = buildNameMap();
  const nodeName = nameMap[nodeId] || nodeId;
  const chunks: Chunk[] = [];

  if (content.explanation) {
    chunks.push(
      ...splitText(content.explanation, nodeId, nodeName, "explanation")
    );
  }
  if (content.codeExample) {
    chunks.push(
      ...splitText(content.codeExample, nodeId, nodeName, "codeExample")
    );
  }
  if (content.diagram && content.diagram.trim().length > 0) {
    chunks.push({
      id: `${nodeId}-diagram-0`,
      nodeId,
      nodeName,
      field: "diagram",
      chunkIndex: 0,
      text: content.diagram.trim(),
    });
  }

  return chunks;
}
