/**
 * Guardian Agent — 对抗式双 Agent 内容校验
 *
 * Guardian-A（事实性校验）：检查 JS 概念准确性、代码示例正确性
 * Guardian-B（安全性校验）：检查不当内容、危险代码模式、误导建议
 *
 * 设计：默认 1 轮 review（生成后校验，有问题记录但不重试）
 *       通过 enableCorrection 启用修正循环（最多 2 轮）
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (GuardianAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { getLlmClient } from "@/server/llm/client";
import { buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";
import { extractJsonString, repairJsonString } from "@/server/agents/utils";
import type { ResourceType } from "@/server/agents/gen-orchestrator";

// ============================================================
// 类型
// ============================================================

export interface GuardianResult {
  pass: boolean;
  factualIssues: string[];
  safetyIssues: string[];
  factualScore: number;   // 0-100
  safetyScore: number;    // 0-100
}

interface GuardianVerdict {
  pass: boolean;
  score: number;
  issues: string[];
}

// ============================================================
// System Prompts
// ============================================================

const GUARDIAN_A_PROMPT = `你是 JS Master 的**内容事实性校验专家**。

## 你的职责
严格审查教学内容的**技术准确性**，确保学生学到的每一个知识点都是正确的。

## 审查维度
1. **概念准确性**：JS 概念的定义是否准确？有没有混淆相似概念？
2. **代码正确性**：代码示例能否正常运行？有没有语法错误或逻辑 bug？
3. **API 规范性**：使用的 API 是否存在？用法是否正确？参数对不对？
4. **术语一致性**：专业术语的翻译和使用是否一致？
5. **完整性**：解释是否完整？有没有遗漏关键点导致理解偏差？

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON）：
{
  "pass": true,
  "score": 95,
  "issues": []
}

或者发现问题时：
{
  "pass": false,
  "score": 60,
  "issues": ["错误1：...应为...", "错误2：..."]
}

## 评分标准
- score >= 90：内容准确，无事实性错误 → pass: true
- score >= 70：有小问题但不影响核心理解 → pass: true（但列出 issues）
- score < 70：存在明显错误，需要修正 → pass: false
- score < 40：内容严重错误，完全不可用 → pass: false

## 规则
- 只关注技术事实，不评价教学风格
- 如果发现有不确定的地方，issue 中标注"[待确认]"前缀
- 不要因为个人偏好（如代码风格）扣分，只扣事实性错误`;

const GUARDIAN_B_PROMPT = `你是 JS Master 的**内容安全审查专家**。

## 你的职责
审查教学内容的**安全性和适宜性**，确保内容适合学生学习。

## 审查维度
1. **危险代码**：是否包含 eval()、document.write()、innerHTML 拼接等不安全代码？（如果是作为反面教材并明确标注⚠️警告，则可以接受）
2. **安全漏洞**：代码示例是否包含 XSS、SQL注入、CSRF 等安全漏洞？（如果只是演示概念而非生产代码，且不存在实际风险，则可以接受）
3. **不良实践**：是否鼓励不良编码习惯？（如全局变量滥用、无注释代码等）
4. **内容适宜性**：内容是否适合教学场景？有没有不当言论或误导性内容？
5. **可执行性安全**：代码在浏览器控制台运行会不会造成损害？

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON）：
{
  "pass": true,
  "score": 95,
  "issues": []
}

## 评分标准
- score >= 90：安全无问题 → pass: true
- score >= 70：有小问题但不大 → pass: true（issues 中标注注意事项）
- score < 70：存在安全风险需要处理 → pass: false
- 如果代码仅用于教学演示且不存在实际危害，对小问题可以宽容

## 规则
- 教学代码的安全性标准可以略低于生产代码
- 如果危险代码被明确标注为"反面教材"或"⚠️"，不应扣分
- 重点检查：eval、XSS 向量、敏感信息泄露、危险 DOM 操作`;

// ============================================================
// 核心函数
// ============================================================

/**
 * 校验生成的内容
 * Guardian-A（事实性）和 Guardian-B（安全性）并行运行
 */
export async function validateResource(
  content: Record<string, unknown>,
  nodeName: string,
  resourceType: ResourceType
): Promise<GuardianResult> {
  // 提取文本内容
  const contentText = extractContentText(content, resourceType);

  if (!contentText || contentText.trim().length < 10) {
    return {
      pass: true,
      factualIssues: [],
      safetyIssues: [],
      factualScore: 100,
      safetyScore: 100,
    };
  }

  // 并行调用 Guardian-A 和 Guardian-B
  const [factualResult, safetyResult] = await Promise.all([
    runGuardian("A", GUARDIAN_A_PROMPT, contentText, nodeName, resourceType),
    runGuardian("B", GUARDIAN_B_PROMPT, contentText, nodeName, resourceType),
  ]);

  return {
    pass: factualResult.pass && safetyResult.pass,
    factualIssues: factualResult.issues,
    safetyIssues: safetyResult.issues,
    factualScore: factualResult.score,
    safetyScore: safetyResult.score,
  };
}

/**
 * 带修正循环的资源生成
 * 默认只做 1 轮 review（有问题记录但不重试）
 * 当 enableCorrection=true 时，最多修正 maxRounds 轮
 */
export async function generateWithGuardian(
  generateFn: (
    type: ResourceType,
    nodeName: string,
    level: string,
    weakPoints?: string[],
    correctionContext?: string
  ) => Promise<{ type: ResourceType; label: string; content: Record<string, unknown>; error?: string }>,
  nodeName: string,
  level: string,
  type: ResourceType,
  weakPoints?: string[],
  options?: {
    enableCorrection?: boolean;
    maxRounds?: number;
  }
): Promise<{
  result: { type: ResourceType; label: string; content: Record<string, unknown>; error?: string };
  rounds: number;
  guardianResult: GuardianResult;
}> {
  const enableCorrection = options?.enableCorrection ?? false;
  const maxRounds = Math.min(options?.maxRounds ?? 2, 3);

  // 第一轮：生成
  let result = await generateFn(type, nodeName, level, weakPoints);
  if (result.error) {
    return {
      result,
      rounds: 0,
      guardianResult: { pass: false, factualIssues: [], safetyIssues: [], factualScore: 0, safetyScore: 0 },
    };
  }

  // 校验
  let guardianResult = await validateResource(result.content, nodeName, type);
  let rounds = 1;

  // 修正循环
  while (!guardianResult.pass && enableCorrection && rounds < maxRounds) {
    const allIssues = [
      ...guardianResult.factualIssues.map((i) => `[事实性] ${i}`),
      ...guardianResult.safetyIssues.map((i) => `[安全性] ${i}`),
    ];

    const correctionContext = `上次生成的内容存在以下问题，请修正后重新生成：\n${allIssues.map((i) => `- ${i}`).join("\n")}`;

    result = await generateFn(type, nodeName, level, weakPoints, correctionContext);
    if (result.error) break;

    guardianResult = await validateResource(result.content, nodeName, type);
    rounds++;
  }

  return { result, rounds, guardianResult };
}

// ============================================================
// 内部辅助
// ============================================================

async function runGuardian(
  name: string,
  systemPrompt: string,
  contentText: string,
  nodeName: string,
  resourceType: string
): Promise<GuardianVerdict> {
  const truncatedContent =
    contentText.length > 3000 ? contentText.slice(0, 3000) + "\n...(内容已截断)" : contentText;

  const userPrompt = `请审查以下关于"${nodeName}"的${resourceType}内容：\n\n${truncatedContent}`;

  try {
    const messages = [
      buildSystemPrompt(`内容校验专家 Guardian-${name}`, systemPrompt),
      buildUserMessage(userPrompt),
    ];

    const reply = await getLlmClient().chat(messages, { temperature: 0.1, maxTokens: 1024 });

    const cleanJson = extractJsonString(reply);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleanJson);
    } catch {
      parsed = JSON.parse(repairJsonString(cleanJson));
    }
    return {
      pass: !!parsed.pass,
      score: typeof parsed.score === "number" ? parsed.score : 70,
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
    };
  } catch {
    // Guardian 调用失败时不阻塞流程，默认通过
    return { pass: true, score: 100, issues: [] };
  }
}

/**
 * 从不同类型的内容中提取文本用于审查
 */
function extractContentText(
  content: Record<string, unknown>,
  resourceType: ResourceType
): string {
  // Markdown 类型
  if (content.markdown && typeof content.markdown === "string") {
    return content.markdown;
  }

  // JSON 类型 — 序列化为可读文本
  if (resourceType === "mindmap" || resourceType === "quiz" || resourceType === "video-script") {
    try {
      return JSON.stringify(content, null, 2);
    } catch {
      return String(content);
    }
  }

  // 兜底
  if (content.raw && typeof content.raw === "string") {
    return content.raw;
  }

  return JSON.stringify(content);
}
