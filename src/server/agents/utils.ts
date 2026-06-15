/**
 * Agent 共享工具函数
 *
 * 合并了之前分散在 7 个 Agent 文件中的重复逻辑：
 * - extractJsonString：从 LLM 回复中提取 JSON 字符串
 * - repairJsonString：修复未转义控制字符（状态机）
 * - clamp：数值钳位
 *
 * 使用 architecture glossary 术语：
 * - 这些是内部工具函数，不构成独立接缝
 * - 每个函数 = 一个小接口（纯函数，无 I/O）
 */

// ============================================================
// JSON 提取
// ============================================================

/**
 * 从 LLM 回复中提取最可能是 JSON 的字符串片段。
 * 策略：优先取 markdown 代码块内容，否则取最外层花括号范围，兜底返回原文。
 */
export function extractJsonString(reply: string): string {
  // 策略 1：```json ... ``` 代码块
  const jsonMatch = reply.match(/```json\n?([\s\S]*?)\n?```/);
  if (jsonMatch) return jsonMatch[1];

  // 策略 2：裸花括号范围
  const braceStart = reply.indexOf("{");
  const braceEnd = reply.lastIndexOf("}");
  if (braceStart >= 0 && braceEnd > braceStart) {
    return reply.slice(braceStart, braceEnd + 1);
  }

  // 兜底：返回原文
  return reply;
}

/**
 * 从 LLM 回复中提取并解析 JSON。
 * 自动尝试 repairJsonString 修复未转义控制字符。
 * 解析失败时返回 fallback。
 */
export function parseJsonFromReply<T>(reply: string, fallback: T): T {
  const jsonStr = extractJsonString(reply);

  // 尝试直接解析
  try {
    return JSON.parse(jsonStr);
  } catch {
    // 尝试修复后再解析
    try {
      return JSON.parse(repairJsonString(jsonStr));
    } catch {
      return fallback;
    }
  }
}

// ============================================================
// JSON 修复
// ============================================================

/**
 * 修复 AI 生成的 JSON 字符串中的未转义控制字符。
 * 使用状态机追踪字符串边界，只转义字符串值内的 \n \r \t。
 *
 * 背景：星火大模型生成的长文本 JSON（如 markdown 讲义、代码示例）
 * 经常包含 literal \n \t 而非 \\n \\t，导致 JSON.parse 报错。
 * 此状态机通过追踪引号边界，精确识别字符串值范围内的控制字符并转义。
 */
export function repairJsonString(jsonStr: string): string {
  let result = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const ch = jsonStr[i];

    if (escaped) {
      result += ch;
      escaped = false;
      continue;
    }

    if (ch === "\\") {
      result += ch;
      escaped = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      result += ch;
      continue;
    }

    if (inString) {
      if (ch === "\n") result += "\\n";
      else if (ch === "\r") result += "\\r";
      else if (ch === "\t") result += "\\t";
      else result += ch;
    } else {
      result += ch;
    }
  }

  return result;
}

// ============================================================
// 数值工具
// ============================================================

/**
 * 将值钳位到 [min, max] 范围。
 * 输入可能是 LLM 返回的任意类型（number / string / undefined），
 * 非数值类型使用 defaultVal（默认 50）。
 */
export function clamp(
  value: unknown,
  min: number,
  max: number,
  defaultVal: number = 50
): number {
  const num = typeof value === "number" ? value : defaultVal;
  return Math.max(min, Math.min(max, num));
}
