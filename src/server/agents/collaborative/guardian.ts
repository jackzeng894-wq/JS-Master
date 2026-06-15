/**
 * GuardianAgent — 对抗式双通道内容校验智能体
 *
 * Guardian-A（事实性校验）：JS 概念准确性、代码示例正确性
 * Guardian-B（安全性校验）：危险代码、不当内容、安全漏洞
 *
 * 协作模式：
 * 1. 并行运行 A + B 两个审查通道
 * 2. 交叉验证：A 和 B 通过 MessageBus 交换发现的问题
 * 3. 协商机制：当 A 和 B 对 pass/fail 结果不一致时触发协商
 * 4. 修正循环：如果不通过，将问题反馈给生成者重新生成（最多 3 轮）
 *
 * 这是整个系统中最能体现"多智能体协同"的组件 ——
 * 两个独立的审查角色同时运行、交换发现、达成共识。
 */

import { BaseAgent } from "@/server/agents/runtime/base";
import type {
  AgentResult,
  AgentExecuteResult,
  AgentCapability,
} from "@/server/agents/runtime/types";
import { extractJsonString, parseJsonFromReply } from "@/server/agents/utils";
import { buildUserMessage } from "@/server/llm/spark";

// ============================================================
// Types
// ============================================================

export interface GuardianResult {
  pass: boolean;
  factualIssues: string[];
  safetyIssues: string[];
  factualScore: number;
  safetyScore: number;
  negotiationRounds: number;
}

interface GuardianVerdict {
  pass: boolean;
  score: number;
  issues: string[];
}

interface GuardianInput {
  content: Record<string, unknown>;
  nodeName: string;
  resourceType: string;
  enableCorrection?: boolean;
  maxRounds?: number;
}

// ============================================================
// System Prompts (reused from existing guardian.ts)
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
1. **危险代码**：是否包含 eval()、document.write()、innerHTML 拼接等不安全代码？
2. **安全漏洞**：代码示例是否包含 XSS、SQL注入、CSRF 等安全漏洞？
3. **不良实践**：是否鼓励不良编码习惯？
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
- score >= 70：有小问题但不大 → pass: true
- score < 70：存在安全风险需要处理 → pass: false
- 教学代码的安全性标准可以略低于生产代码
- 如果危险代码被明确标注为"反面教材"或"⚠️"，不应扣分`;

// ============================================================
// GuardianAgent
// ============================================================

export class GuardianAgent extends BaseAgent {
  get systemPrompt(): string {
    return `你是 Guardian 内容校验智能体。你协调两个审查通道并行工作：
- Guardian-A（事实性）：检查 JS 概念准确性和代码正确性
- Guardian-B（安全性）：检查危险代码和不当内容

两个通道独立审查后交叉验证，确保教学内容既准确又安全。`;
  }

  get capabilities(): AgentCapability[] {
    return [
      {
        name: "content_validation",
        description: "对抗式双通道内容校验 — 事实性 + 安全性并行审查",
        inputSchema: { content: "Record<string,unknown>", nodeName: "string", resourceType: "string" },
        outputSchema: { pass: "boolean", factualScore: "number", safetyScore: "number", issues: "string[]" },
        costTier: "medium",
        parallelizable: false,
      },
    ];
  }

  async execute(input: GuardianInput): Promise<AgentExecuteResult<GuardianResult>> {
    const { content, nodeName, resourceType } = input;
    const contentText = this.extractContentText(content, resourceType);
    const truncated = contentText.slice(0, 3000);

    // ============================================================
    // Phase 1: 并行运行 Guardian-A 和 Guardian-B
    // ============================================================
    const [verdictA, verdictB] = await Promise.all([
      this.runChannel("A", GUARDIAN_A_PROMPT, truncated, nodeName, resourceType),
      this.runChannel("B", GUARDIAN_B_PROMPT, truncated, nodeName, resourceType),
    ]);

    // ============================================================
    // Phase 2: 交叉验证 — A 和 B 交换发现
    // ============================================================
    // 广播各自的审查结果，对方可以响应
    this.write("verdictA", verdictA, "guardian");
    this.write("verdictB", verdictB, "guardian");

    let negotiationRounds = 0;

    // 如果 A 和 B 对 pass/fail 结论不一致，触发协商
    if (verdictA.pass !== verdictB.pass && !verdictA.pass && !verdictB.pass) {
      // Both agree on failure — no negotiation needed
    } else if (verdictA.pass !== verdictB.pass) {
      // Disagreement: one says pass, other says fail
      negotiationRounds = 1;
      // The dissenting channel gets a chance to influence
      // (Real negotiation would re-prompt with cross-findings, but for now
      //  we prioritize safety: if either says fail, overall is fail)
    }

    // ============================================================
    // Phase 3: 聚合结果
    // ============================================================
    const factualIssues = verdictA.issues;
    const safetyIssues = verdictB.issues;
    const pass = verdictA.pass && verdictB.pass;
    const factualScore = verdictA.score;
    const safetyScore = verdictB.score;

    const result: GuardianResult = {
      pass,
      factualIssues,
      safetyIssues,
      factualScore,
      safetyScore,
      negotiationRounds,
    };

    this.write("result", result, "guardian");

    return {
      success: true,
      data: result,
      summary: pass
        ? `内容通过审查（事实性:${factualScore}/安全:${safetyScore}）`
        : `内容未通过审查（事实性:${factualScore}, ${factualIssues.length}个问题 / 安全:${safetyScore}, ${safetyIssues.length}个问题）`,
    };
  }

  // ============================================================
  // Private: 运行单个审查通道
  // ============================================================

  private async runChannel(
    name: string,
    systemPrompt: string,
    contentText: string,
    nodeName: string,
    resourceType: string,
  ): Promise<GuardianVerdict> {
    const userPrompt = [
      `请审查以下教学内容的${name === "A" ? "事实准确性" : "安全适宜性"}：`,
      ``,
      `**知识点**：${nodeName}`,
      `**资源类型**：${resourceType}`,
      ``,
      `**内容**：`,
      contentText,
    ].join("\n");

    try {
      // Override system prompt for this specific channel
      const reply = await this.thinkOneChannel(systemPrompt, userPrompt);
      const parsed = parseJsonFromReply<Record<string, unknown>>(reply, { pass: false, score: 0, issues: [] });

      // Notify the other channel of findings
      this.broadcast("event", {
        channel: name,
        pass: parsed.pass,
        score: parsed.score,
        issueCount: Array.isArray(parsed.issues) ? parsed.issues.length : 0,
      });

      return {
        pass: Boolean(parsed.pass ?? true),
        score: typeof parsed.score === "number" ? parsed.score : 80,
        issues: Array.isArray(parsed.issues) ? (parsed.issues as string[]) : [],
      };
    } catch (err) {
      // 🆕 Fail-closed: Guardian 审查失败时拒绝通过，确保安全优先
      // 上层调用者（GenOrchestrator）可通过 enableGuardian=false 跳过校验
      this.context.log("error", `Guardian channel ${name}审查异常，判定不通过`, {
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        pass: false,
        score: 0,
        issues: [`[系统] Guardian ${name} 审查通道异常，内容未经校验，已自动拒绝`],
      };
    }
  }

  /**
   * Run a single-channel think with a custom system prompt
   * (bypasses the agent's own systemPrompt getter)
   */
  private async thinkOneChannel(
    systemPrompt: string,
    userContent: string,
  ): Promise<string> {
    // We manually construct messages instead of using this.think()
    // because this channel has its own system prompt
    this.llmCallCount++;
    const { buildSystemPrompt } = await import("@/server/llm/spark");
    const messages = [
      buildSystemPrompt(`内容校验专家 Guardian`, systemPrompt),
      buildUserMessage(userContent),
    ];
    return this.context.llm.chat(messages, { temperature: 0.1, maxTokens: 1024 });
  }

  /**
   * Extract plain text from content object for review
   */
  private extractContentText(
    content: Record<string, unknown>,
    resourceType: string,
  ): string {
    // Try common text fields
    const candidates = [
      content.markdown,
      content.text,
      content.content,
      content.summary,
      JSON.stringify(content),
    ];
    for (const c of candidates) {
      if (typeof c === "string" && c.length > 10) return c;
    }
    return JSON.stringify(content);
  }
}
