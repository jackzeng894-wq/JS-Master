/**
 * ChromaDB 向量存储客户端
 *
 * 封装 ChromaDB 操作，使用轻量级哈希投影嵌入函数（零 ONNX 依赖）。
 * 提供：initCollection / indexAll / search / indexSingleNode
 */

import type { Chunk } from "./chunker";
import { LightweightEmbeddingFunction } from "./lightweight-embedder";
import type { IEmbeddingFunction } from "./lightweight-embedder";

// ChromaDB 连接配置
const CHROMA_URL = process.env.CHROMA_URL || "http://localhost:8000";
const COLLECTION_NAME = "js_knowledge";
const VECTOR_DIMENSION = 384;

let _client: unknown = null;
let _collection: unknown = null;
let _embeddingFunction: IEmbeddingFunction | null = null;

function getEmbeddingFunction(): IEmbeddingFunction {
  if (!_embeddingFunction) {
    _embeddingFunction = new LightweightEmbeddingFunction(VECTOR_DIMENSION);
  }
  return _embeddingFunction;
}

async function getChromaClient() {
  if (_client) return _client;
  const { ChromaClient } = await import("chromadb");
  _client = new ChromaClient({ path: CHROMA_URL });
  return _client;
}

async function getCollection() {
  if (_collection) return _collection;
  const client = await getChromaClient();
  const ef = getEmbeddingFunction();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  _collection = await (client as any).getOrCreateCollection({
    name: COLLECTION_NAME,
    metadata: { "hnsw:space": "cosine" },
    embeddingFunction: ef, // ← 使用轻量级嵌入，不触发 chromadb-default-embed
  });
  return _collection;
}

/**
 * 初始化/重建集合（幂等）
 */
export async function initCollection(): Promise<void> {
  try {
    const client = await getChromaClient();
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (client as any).deleteCollection({ name: COLLECTION_NAME });
    } catch {
      // 集合不存在时忽略
    }
    _collection = null;
    await getCollection();
  } catch (error) {
    console.warn("[RAG] ChromaDB 连接失败，RAG 功能不可用:", error);
    throw error;
  }
}

/**
 * 全量索引所有分块
 */
export async function indexAll(chunks: Chunk[]): Promise<number> {
  if (chunks.length === 0) return 0;

  const collection = await getCollection();

  // 分批插入（Chroma 单次 add 上限约 500 条）
  const BATCH_SIZE = 100;
  let totalIndexed = 0;

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (collection as any).add({
      ids: batch.map((c) => c.id),
      documents: batch.map((c) => c.text),
      metadatas: batch.map((c) => ({
        nodeId: c.nodeId,
        nodeName: c.nodeName,
        field: c.field,
        chunkIndex: c.chunkIndex,
      })),
    });
    totalIndexed += batch.length;
  }

  return totalIndexed;
}

/**
 * 搜索结果类型
 */
export interface SearchResult {
  id: string;
  nodeId: string;
  nodeName: string;
  field: string;
  text: string;
  distance: number;
}

/**
 * 语义搜索
 * @param query 查询文本
 * @param k 返回结果数
 */
export async function search(
  query: string,
  k: number = 5
): Promise<SearchResult[]> {
  try {
    const collection = await getCollection();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const results = await (collection as any).query({
      queryTexts: [query],
      nResults: k,
    });

    if (!results || !results.ids || !results.ids[0]) return [];

    const searchResults: SearchResult[] = [];
    for (let i = 0; i < results.ids[0].length; i++) {
      const metadata = results.metadatas?.[0]?.[i] || {};
      searchResults.push({
        id: results.ids[0][i] as string,
        nodeId: metadata.nodeId as string || "",
        nodeName: metadata.nodeName as string || "",
        field: metadata.field as string || "",
        text: results.documents?.[0]?.[i] as string || "",
        distance: (results.distances?.[0]?.[i] as number) ?? 1,
      });
    }

    return searchResults.filter((r) => r.id);
  } catch (error) {
    console.warn("[RAG] 搜索失败:", error);
    return [];
  }
}

/**
 * 索引单个节点的分块（增量更新）
 * 先删除该节点的旧分块，再插入新分块
 */
export async function indexSingleNode(chunks: Chunk[]): Promise<number> {
  if (chunks.length === 0) return 0;

  const collection = await getCollection();

  // 删除该节点的旧分块
  const nodeIds: string[] = [];
  for (const c of chunks) {
    if (nodeIds.indexOf(c.nodeId) === -1) {
      nodeIds.push(c.nodeId);
    }
  }
  for (const nodeId of nodeIds) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const existing = await (collection as any).get({
        where: { nodeId },
      });
      if (existing?.ids?.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (collection as any).delete({ ids: existing.ids });
      }
    } catch {
      // 忽略删除失败
    }
  }

  return indexAll(chunks);
}
