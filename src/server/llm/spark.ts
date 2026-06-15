/**
 * 讯飞星火 Spark API 封装
 * 支持 Spark 4.0 Ultra / Max / Pro
 *
 * 官方文档: https://www.xfyun.cn/doc/spark/Web.html
 *
 * 零 npm 依赖 — 使用自实现的 TlsWebSocket (纯 Node.js 内置模块)
 * 彻底杜绝 webpack 打包原生模块的编译问题。
 */

import crypto from "crypto";
import { TlsWebSocket } from "@/server/llm/ws-client";

// ============================================================
// 常量
// ============================================================

const SPARK_HOST = "spark-api.xf-yun.com";
const SPARK_PATHS: Record<string, string> = {
  "spark-4.0-ultra": "/v4.0/chat",
  "spark-max": "/v3.5/chat",
  "spark-pro": "/v3.1/chat",
};
const SPARK_DOMAINS: Record<string, string> = {
  "spark-4.0-ultra": "4.0Ultra",
  "spark-max": "generalv3.5",
  "spark-pro": "generalv3",
};

// ============================================================
// 类型
// ============================================================

export interface SparkMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface SparkResponse {
  header: { code: number; message: string; sid: string; status: number };
  payload: {
    choices: {
      status: number;
      seq: number;
      text: { role: string; content: string; index: number }[];
    };
    usage?: {
      text: {
        question_tokens: number;
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
      };
    };
  };
}

export type SparkModelVersion = "spark-4.0-ultra" | "spark-max" | "spark-pro";

// ============================================================
// 鉴权
// ============================================================

function getSparkConfig() {
  const appId = process.env.SPARK_APP_ID;
  const apiKey = process.env.SPARK_API_KEY;
  const apiSecret = process.env.SPARK_API_SECRET;
  if (!appId || !apiKey || !apiSecret) {
    throw new Error("缺少讯飞星火 API 配置");
  }
  return { appId, apiKey, apiSecret };
}

function buildWSUrl(apiKey: string, apiSecret: string, path: string): string {
  const host = SPARK_HOST;
  const date = new Date().toUTCString();
  const signatureOrigin = `host: ${host}\ndate: ${date}\nGET ${path} HTTP/1.1`;
  const signature = crypto.createHmac("sha256", apiSecret).update(signatureOrigin).digest("base64");
  const authorizationOrigin = `api_key="${apiKey}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`;
  const authorization = Buffer.from(authorizationOrigin).toString("base64");
  return `wss://${host}${path}?authorization=${authorization}&date=${encodeURIComponent(date)}&host=${host}`;
}

// ============================================================
// 核心函数
// ============================================================

/**
 * 非流式调用
 */
export function sparkChat(
  messages: SparkMessage[],
  options: {
    model?: SparkModelVersion;
    temperature?: number;
    maxTokens?: number;
    uid?: string;
  } = {}
): Promise<string> {
  const {
    model = "spark-4.0-ultra",
    temperature = 0.7,
    maxTokens = 4096,
    uid,
  } = options;

  const { appId } = getSparkConfig();
  const path = SPARK_PATHS[model] || SPARK_PATHS["spark-4.0-ultra"];
  const domain = SPARK_DOMAINS[model] || SPARK_DOMAINS["spark-4.0-ultra"];
  const { apiKey, apiSecret } = getSparkConfig();
  const url = buildWSUrl(apiKey, apiSecret, path);

  return new Promise((resolve, reject) => {
    const ws = new TlsWebSocket();
    let fullContent = "";
    let timer: NodeJS.Timeout;

    ws.on("open", () => {
      ws.send(
        JSON.stringify({
          header: { app_id: appId, uid: uid || "js-master-user" },
          parameter: { chat: { domain, temperature, max_tokens: maxTokens } },
          payload: { message: { text: messages } },
        })
      );
      timer = setTimeout(() => {
        ws.close();
        reject(new Error("星火 API 请求超时 (30s)"));
      }, 30000);
    });

    ws.on("message", (data: Buffer) => {
      try {
        const resp: SparkResponse = JSON.parse(data.toString());
        if (resp.header.code !== 0) {
          clearTimeout(timer);
          ws.close();
          reject(new Error(`星火 API 错误 (code=${resp.header.code}): ${resp.header.message}`));
          return;
        }
        const texts = resp.payload?.choices?.text;
        if (texts) for (const t of texts) fullContent += t.content;
        if (resp.header.status === 2) {
          clearTimeout(timer);
          ws.close();
          resolve(fullContent);
        }
      } catch {}
    });

    ws.on("error", (err: Error) => { clearTimeout(timer); reject(err); });
    ws.on("close", (code: number) => {
      clearTimeout(timer);
      if (code !== 1000 && !fullContent) reject(new Error(`WebSocket 异常关闭 (code=${code})`));
    });

    ws.connect(url);
  });
}

/**
 * 流式调用
 */
export async function* sparkChatStream(
  messages: SparkMessage[],
  options: {
    model?: SparkModelVersion;
    temperature?: number;
    maxTokens?: number;
    uid?: string;
  } = {}
): AsyncGenerator<string, void, unknown> {
  const {
    model = "spark-4.0-ultra",
    temperature = 0.7,
    maxTokens = 4096,
    uid,
  } = options;

  const { appId } = getSparkConfig();
  const path = SPARK_PATHS[model] || SPARK_PATHS["spark-4.0-ultra"];
  const domain = SPARK_DOMAINS[model] || SPARK_DOMAINS["spark-4.0-ultra"];
  const { apiKey, apiSecret } = getSparkConfig();
  const url = buildWSUrl(apiKey, apiSecret, path);

  const chunks: string[] = [];
  let resolveNext: ((v: string | null) => void) | null = null;
  let isDone = false;
  let error: Error | null = null;

  const ws = new TlsWebSocket();
  let timer: NodeJS.Timeout;

  const flush = () => {
    while (chunks.length > 0 && resolveNext) {
      const r = resolveNext;
      resolveNext = null;
      r(chunks.shift()!);
    }
  };

  ws.on("open", () => {
    ws.send(
      JSON.stringify({
        header: { app_id: appId, uid: uid || "js-master-user" },
        parameter: { chat: { domain, temperature, max_tokens: maxTokens } },
        payload: { message: { text: messages } },
      })
    );
    timer = setTimeout(() => {
      error = new Error("星火 API 请求超时 (30s)");
      isDone = true;
      if (resolveNext) resolveNext(null);
      ws.close();
    }, 30000);
  });

  ws.on("message", (data: Buffer) => {
    try {
      const resp: SparkResponse = JSON.parse(data.toString());
      if (resp.header.code !== 0) {
        clearTimeout(timer);
        error = new Error(`星火 API 错误 (code=${resp.header.code}): ${resp.header.message}`);
        isDone = true;
        if (resolveNext) resolveNext(null);
        ws.close();
        return;
      }
      const texts = resp.payload?.choices?.text;
      if (texts) for (const t of texts) chunks.push(t.content);
      flush();
      if (resp.header.status === 2) {
        clearTimeout(timer);
        isDone = true;
        if (resolveNext) resolveNext(null);
        ws.close();
      }
    } catch {}
  });

  ws.on("error", (err: Error) => {
    clearTimeout(timer);
    error = err;
    isDone = true;
    if (resolveNext) resolveNext(null);
  });

  ws.on("close", () => {
    clearTimeout(timer);
    isDone = true;
    if (resolveNext) resolveNext(null);
  });

  ws.connect(url);

  try {
    while (true) {
      if (chunks.length > 0) yield chunks.shift()!;
      else if (isDone) {
        if (error) throw error;
        return;
      } else {
        const next = await new Promise<string | null>((r) => { resolveNext = r; });
        if (next === null) {
          if (error) throw error;
          return;
        }
        yield next;
      }
    }
  } finally {
    ws.close();
  }
}

// ============================================================
// 工具函数
// ============================================================

export function buildSystemPrompt(role: string, context?: string): SparkMessage {
  return { role: "system", content: `你是 JS Master 系统中的 ${role}。${context || ""}`.trim() };
}

export function buildUserMessage(content: string): SparkMessage {
  return { role: "user", content };
}

export function buildAssistantMessage(content: string): SparkMessage {
  return { role: "assistant", content };
}
