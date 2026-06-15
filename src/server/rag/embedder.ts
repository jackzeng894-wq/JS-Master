/**
 * RAG 嵌入层抽象
 *
 * 默认使用 ChromaDB 内置的 all-MiniLM-L6-v2 嵌入（服务端处理）。
 * 预留接口后续可切换到 Spark 嵌入 API 或其他提供商。
 */

export interface EmbeddingProvider {
  /** 嵌入文本列表，返回向量数组 */
  embed(texts: string[]): Promise<number[][]>;
  /** 向量维度 */
  readonly dimension: number;
}

/**
 * ChromaDB 默认嵌入提供者
 * 文本直接传给 Chroma 服务端，由服务端完成嵌入，客户端无需做本地推理。
 */
export function createDefaultEmbedder(): EmbeddingProvider {
  return {
    // ChromaDB all-MiniLM-L6-v2 输出 384 维
    dimension: 384,

    async embed(_texts: string[]): Promise<number[][]> {
      // Chroma 默认嵌入由服务端处理，客户端不需要本地推理。
      // 返回空数组作为占位——实际嵌入在 vector-store.ts 中由 Chroma 服务端完成。
      // 如果未来需要客户端嵌入（如 Spark API），在此实现 HTTP 调用。
      throw new Error(
        "Default embedder delegates to Chroma server. Use vector-store.ts directly."
      );
    },
  };
}
