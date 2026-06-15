/**
 * 轻量级嵌入函数 — 纯 JS 哈希投影，零外部依赖
 *
 * 不依赖 chromadb-default-embed / ONNX / HuggingFace 模型下载。
 * 采用"哈希技巧"（hashing trick）：将文本 token 哈希投影到固定维度向量，
 * 配合 ChromaDB 的 cosine 相似度，实现轻量语义检索。
 *
 * 中文：字符级别 bigram 分词
 * 英文/代码：空白字符分词 + 小写化
 *
 * 质量虽不及 transformer 模型，但：
 * - 零安装成本（119MB ONNX 模型跳过）
 * - 对 JS 知识库的关键词/代码片段检索足够
 * - 可通过 setEmbeddingProvider() 热替换为真实模型
 */

/**
 * 嵌入函数接口（匹配 chromadb IEmbeddingFunction）
 */
export interface IEmbeddingFunction {
  generate(texts: string[]): Promise<number[][]>;
}

const DEFAULT_DIMENSION = 384; // 与 all-MiniLM-L6-v2 对齐

/**
 * tokenize — 中文走 bigram，其他走空白分词
 */
function tokenize(text: string): string[] {
  const tokens: string[] = [];

  // 分离中文片段和非中文片段
  // 中文字符范围：一-鿿
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/[一-鿿]/.test(ch)) {
      // 收集连续中文
      const buf: string[] = [];
      while (i < text.length && /[一-鿿]/.test(text[i])) {
        buf.push(text[i]);
        i++;
      }
      const segment = buf.join("");
      // 中文字符 bigram
      for (let j = 0; j < segment.length - 1; j++) {
        tokens.push(segment.slice(j, j + 2));
      }
      // 单字符也加入（覆盖单字词）
      for (const c of segment) {
        tokens.push(c);
      }
    } else {
      // 收集连续非中文
      const buf: string[] = [];
      while (i < text.length && !/[一-鿿]/.test(text[i])) {
        buf.push(text[i]);
        i++;
      }
      const segment = buf.join("").toLowerCase();
      // 按空白/标点分词
      // eslint-disable-next-line no-useless-escape
      const words = segment.split(/[\s.,;:!?()\[\]{}"'`~@#$%^&*+=|\\/<>\-]+/).filter((w) => w.length > 0);
      tokens.push(...words);
    }
  }

  return tokens;
}

/**
 * FNV-1a 哈希（32-bit，稳定输出）
 */
function fnv1a(s: string): number {
  let hash = 2166136261;
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    hash >>>= 0; // 转 unsigned 32-bit
  }
  return hash;
}

/**
 * 生成单个文本的哈希投影向量
 */
function embedOne(text: string, dimension: number): number[] {
  const vec = new Array(dimension).fill(0);
  const tokens = tokenize(text);

  if (tokens.length === 0) return vec;

  // 统计 token 频率
  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) || 0) + 1);
  }

  // TF-IDF 风格：高频 token 权重被 log 压缩
  let totalWeight = 0;
  freq.forEach((count, token) => {
    const idx = fnv1a(token) % dimension;
    const weight = Math.log1p(count); // log(1 + count) 压缩
    vec[idx] += weight;
    totalWeight += weight * weight;
  });

  // L2 归一化
  const norm = Math.sqrt(totalWeight);
  if (norm > 0) {
    for (let i = 0; i < dimension; i++) {
      vec[i] /= norm;
    }
  }

  return vec;
}

export class LightweightEmbeddingFunction implements IEmbeddingFunction {
  private dimension: number;

  constructor(dimension: number = DEFAULT_DIMENSION) {
    this.dimension = dimension;
  }

  async generate(texts: string[]): Promise<number[][]> {
    return texts.map((text) => embedOne(text, this.dimension));
  }
}

/** 全局可替换的嵌入提供者 */
let _provider: IEmbeddingFunction = new LightweightEmbeddingFunction();

export function getEmbeddingProvider(): IEmbeddingFunction {
  return _provider;
}

export function setEmbeddingProvider(provider: IEmbeddingFunction): void {
  _provider = provider;
}
