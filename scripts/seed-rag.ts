/**
 * RAG 种子数据脚本
 *
 * 一次性将 18 个知识节点的内容分块后索引到 ChromaDB。
 * 运行前确保 ChromaDB Docker 容器已启动：
 *   docker compose up -d chroma
 *
 * 用法：
 *   npx tsx scripts/seed-rag.ts
 */

import { chunkAllNodes } from "../src/server/rag/chunker";
import { initCollection, indexAll } from "../src/server/rag/vector-store";

async function main() {
  console.log("[seed-rag] 开始 RAG 数据索引...\n");

  // 1. 分块
  const chunks = chunkAllNodes();
  console.log(`  ✓ 分块完成：${chunks.length} 个文本块（18 个知识点）`);

  // 统计
  const nodeIds: string[] = [];
  for (const c of chunks) {
    if (nodeIds.indexOf(c.nodeId) === -1) nodeIds.push(c.nodeId);
  }
  const nodeCount = nodeIds.length;
  console.log(`    - 覆盖 ${nodeCount} 个知识点`);
  const fieldCounts: Record<string, number> = {};
  for (const c of chunks) {
    fieldCounts[c.field] = (fieldCounts[c.field] || 0) + 1;
  }
  for (const [field, count] of Object.entries(fieldCounts)) {
    console.log(`    - ${field}: ${count} 块`);
  }

  // 2. 初始化 Chroma 集合
  console.log("\n  🔌 连接 ChromaDB...");
  try {
    await initCollection();
    console.log("  ✓ 集合已初始化");
  } catch (err) {
    console.error("  ✗ ChromaDB 连接失败。请确认 Docker 容器已启动：");
    console.error("    docker compose up -d chroma");
    console.error(`    错误: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }

  // 3. 索引
  console.log("\n  📝 正在索引到 ChromaDB...");
  try {
    const count = await indexAll(chunks);
    console.log(`  ✓ 索引完成：${count} 条向量`);
  } catch (err) {
    console.error(`  ✗ 索引失败: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }

  console.log("\n✅ RAG 数据索引全部完成！");
  console.log(
    "  现在生成资源时 LLM 将自动获取相关知识库上下文，提升内容准确性。"
  );
}

main().catch(console.error);
