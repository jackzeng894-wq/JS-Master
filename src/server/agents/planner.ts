/**
 * 学习路径规划 Agent (Planner)
 *
 * 基于学生知识掌握度分数 + 知识图谱前置依赖关系，
 * 通过 LLM 生成个性化的学习路径建议。
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (LearningPipelineAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { calculateLearningPath } from "@/server/knowledge/graph";

// ============================================================
// 类型
// ============================================================

export interface PathRecommendation {
  nodeId: string;
  priority: "high" | "medium" | "low";
  reason: string;
}

// ============================================================
// System Prompt
// ============================================================

export const PLANNER_SYSTEM_PROMPT = `你是 JS Master 的**学习路径规划顾问**。

## 你的职责
根据学生的学习画像和知识图谱分析结果，为 ta 规划最科学、最高效的 JavaScript 学习路径。

## 对话原则
1. **数据驱动**：你的建议基于下方【学情数据】中的实际分数和优先级，不是凭空推荐
2. **解释原因**：告诉学生为什么某个知识点应该先学/重点学（前置依赖、薄弱点等）
3. **循序渐进**：尊重知识图谱的依赖关系，不要跳跃推荐
4. **鼓励为主**：指出薄弱点时语气温和，给出具体可操作的改进建议
5. **具体可执行**：推荐"下一步学什么"时要具体到知识点名称和学习方式

## 知识点 ID 参考（含中文名）
variables(变量) → operators(运算符) → control-flow(流程控制) → functions-basic(函数基础)
dom-basics(DOM基础) → events(事件处理) → scope(作用域) → closure(闭包) → prototype(原型链)
async-basics(异步基础) → promise(Promise) → es6-features(ES6特性) → modules(模块化)
event-loop(事件循环) → v8-engine(V8引擎) → performance(性能优化) → design-patterns(设计模式) → typescript(TypeScript)

## 回复格式
- 先概述学生的整体学习状况（1-2 句）
- 推荐 3-5 个高优先级知识点，按顺序排列，每个说明理由
- 如果有薄弱点，给出针对性的强化建议
- 最后给出一个鼓励性的"下一步行动"`;

// ============================================================
// 学习路径上下文构建
// ============================================================

/**
 * 根据学生的知识掌握度分数，构建学习路径上下文文本
 * 用于拼接到 system prompt 中传给 LLM
 */
export function buildPlannerContext(
  knowledgeScores: Record<string, number | null>,
  currentLevel: "beginner" | "intermediate" | "advanced" = "beginner"
): string {
  const path = calculateLearningPath(knowledgeScores, currentLevel);

  if (path.length === 0) {
    return `\n\n【学情数据】\n当前层级：${levelLabel(currentLevel)}\n暂无该层级的知识点数据，请先完成基础学习。\n`;
  }

  // 按优先级分组
  const highPriority = path.filter((p) => p.priority === "high");
  const mediumPriority = path.filter((p) => p.priority === "medium");
  const lowPriority = path.filter((p) => p.priority === "low");

  // 统计
  const completedCount = Object.values(knowledgeScores).filter(
    (s) => s !== null && s !== undefined && s >= 60
  ).length;
  const totalCount = Object.keys(knowledgeScores).length || 18;
  const overallProgress = Math.round((completedCount / totalCount) * 100);

  let context = `\n\n【学情数据】\n`;
  context += `当前层级：${levelLabel(currentLevel)}\n`;
  context += `整体进度：${overallProgress}%（${completedCount}/${totalCount} 个知识点已掌握）\n\n`;

  // 薄弱点
  const weakPoints = Object.entries(knowledgeScores)
    .filter(([, score]) => score !== null && score !== undefined && (score as number) < 40);
  if (weakPoints.length > 0) {
    context += `⚠️ 薄弱知识点（掌握度 < 40%）：\n`;
    for (const [nodeId, score] of weakPoints) {
      context += `  - ${nodeId}（当前 ${score}%）\n`;
    }
    context += `\n`;
  }

  // 高优先级推荐
  if (highPriority.length > 0) {
    context += `🔴 高优先级（建议立即学习）：\n`;
    for (const item of highPriority.slice(0, 5)) {
      context += `  - ${item.nodeId}：${item.reason}\n`;
    }
    context += `\n`;
  }

  // 中优先级
  if (mediumPriority.length > 0) {
    context += `🟡 中优先级（可后续学习）：\n`;
    for (const item of mediumPriority.slice(0, 5)) {
      context += `  - ${item.nodeId}：${item.reason}\n`;
    }
    context += `\n`;
  }

  // 低优先级
  if (lowPriority.length > 0 && lowPriority.length <= 5) {
    context += `🟢 已掌握（无需重复学习）：\n`;
    for (const item of lowPriority.slice(0, 5)) {
      context += `  - ${item.nodeId}\n`;
    }
    context += `\n`;
  }

  context += `请根据以上学情数据，为学生提供个性化的学习路径建议。`;

  return context;
}

// ============================================================
// 辅助
// ============================================================

function levelLabel(level: string): string {
  switch (level) {
    case "beginner": return "初级";
    case "intermediate": return "中级";
    case "advanced": return "高级";
    default: return level;
  }
}
