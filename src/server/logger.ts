/**
 * 统一日志模块 — 替换所有裸 console.* 调用
 *
 * 功能：
 * - 结构化日志（时间戳 + 级别 + 模块 + 请求ID）
 * - 开发环境彩色输出，生产环境 JSON 格式
 * - info / warn / error / debug 四级
 *
 * 用法：
 *   import { logger } from "@/server/logger";
 *   logger.info("PreviewSubmit", "提交成功", { sessionId });
 *   logger.error("PushAPI", "推送失败", err);
 */

type LogLevel = "debug" | "info" | "warn" | "error";

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  module: string;
  message: string;
  data?: unknown;
  requestId?: string;
}

// ✅ 不调用 Date.now()，用占位符，运行时由实际调用时刻生成
function formatTime(): string {
  return new Date().toISOString();
}

function formatLog(entry: LogEntry): string {
  const prefix = `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.module}]`;
  const reqId = entry.requestId ? ` [${entry.requestId}]` : "";
  const data = entry.data !== undefined ? ` ${JSON.stringify(entry.data)}` : "";
  return `${prefix}${reqId} ${entry.message}${data}`;
}

// ANSI 颜色（仅终端）
const COLORS: Record<LogLevel, string> = {
  debug: "\x1b[36m", // cyan
  info: "\x1b[32m",  // green
  warn: "\x1b[33m",  // yellow
  error: "\x1b[31m", // red
};
const RESET = "\x1b[0m";

function isDev(): boolean {
  return process.env.NODE_ENV !== "production";
}

function write(level: LogLevel, module: string, message: string, data?: unknown, requestId?: string): void {
  const entry: LogEntry = {
    timestamp: formatTime(),
    level,
    module,
    message,
    data,
    requestId,
  };

  if (isDev()) {
    const color = COLORS[level];
    console.log(`${color}${formatLog(entry)}${RESET}`);
  } else {
    // 生产环境：JSON 格式，适合日志收集
    const json = JSON.stringify(entry);
    if (level === "error") {
      console.error(json);
    } else if (level === "warn") {
      console.warn(json);
    } else {
      console.log(json);
    }
  }
}

/** 请求级上下文：每次 API 请求开始时调用 init()，结束时调用 clear() */
let currentRequestId: string | undefined;

export const logger = {
  /** 设置当前请求 ID（API 路由入口调用） */
  init(requestId?: string): void {
    currentRequestId = requestId ?? `req-${Math.random().toString(36).slice(2, 10)}`;
  },

  /** 清除当前请求上下文 */
  clear(): void {
    currentRequestId = undefined;
  },

  /** 调试级别（仅开发环境输出） */
  debug(module: string, message: string, data?: unknown): void {
    if (isDev()) {
      write("debug", module, message, data, currentRequestId);
    }
  },

  /** 信息级别 */
  info(module: string, message: string, data?: unknown): void {
    write("info", module, message, data, currentRequestId);
  },

  /** 警告级别 */
  warn(module: string, message: string, data?: unknown): void {
    write("warn", module, message, data, currentRequestId);
  },

  /** 错误级别 */
  error(module: string, message: string, data?: unknown): void {
    write("error", module, message, data, currentRequestId);
  },
};
