/**
 * RAG 检索器
 *
 * 将 chroma 搜索结果格式化为可注入 LLM 系统提示的上下文文本。
 */

import { search, type SearchResult } from "./vector-store";

/**
 * 检索相关知识并格式化为 prompt 上下文
 *
 * @param query 查询文本（通常用 nodeName + student level）
 * @param k 返回结果数
 * @returns 格式化的上下文字符串，无结果时返回空字符串
 */
export async function retrieveRelevantContext(
  query: string,
  k: number = 5
): Promise<string> {
  const results = await search(query, k);

  if (results.length === 0) return "";

  return formatSearchResults(results);
}

/**
 * 将搜索结果格式化为 LLM 可用的上下文字符串
 */
function formatSearchResults(results: SearchResult[]): string {
  // 按 nodeId 分组
  const grouped: Record<string, SearchResult[]> = {};
  for (const r of results) {
    if (!grouped[r.nodeId]) grouped[r.nodeId] = [];
    grouped[r.nodeId].push(r);
  }

  const sections: string[] = [];
  sections.push("## 相关知识库内容\n");

  for (const [nodeId, items] of Object.entries(grouped)) {
    const nodeName = items[0].nodeName || nodeId;
    sections.push(`### ${nodeName}`);

    for (const item of items) {
      sections.push(item.text);
      sections.push("");
    }
  }

  sections.push(
    "---\n请基于以上知识库内容，确保生成的教学材料技术准确、内容完整。"
  );

  return sections.join("\n");
}

/**
 * 快速搜索并返回简短摘要（用于调试/日志）
 */
export async function quickSearchPreview(
  query: string,
  k: number = 3
): Promise<string[]> {
  const results = await search(query, k);
  return results.map(
    (r) => `[${r.nodeName}:${r.field}] ${r.text.slice(0, 80)}... (距离:${r.distance.toFixed(3)})`
  );
}
