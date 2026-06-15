/**
 * 内容生成主编排器 (GenOrchestrator)
 *
 * 协调 6 个子 Agent 并行生成多模态资源
 *
 * 注：此文件是当前 API 路由的稳定实现。项目引入了协作 Agent 运行时
 *   (GenOrchestratorAgent) 作为未来演进方向，详见 src/server/agents/collaborative/。
 */

import { getLlmClient } from "@/server/llm/client";
import { buildSystemPrompt, buildUserMessage } from "@/server/llm/spark";
import { extractJsonString, repairJsonString } from "@/server/agents/utils";

// ============================================================
// 类型
// ============================================================

export type ResourceType =
  | "lecture"
  | "mindmap"
  | "quiz"
  | "video-script"
  | "practice"
  | "extended";

export interface GenTask {
  type: ResourceType;
  label: string;
  prompt: string;
}

export interface GenResult {
  type: ResourceType;
  label: string;
  content: Record<string, unknown>;
  error?: string;
}

// ============================================================
// 6 个子 Agent 的 System Prompt 模板
// ============================================================

const SUB_AGENT_PROMPTS: Record<ResourceType, string> = {
  lecture: `你是 JS Master 的**课程讲义专家**。你负责生成结构化的 JavaScript 教学文档。

## 输出格式
请严格按照以下模板输出 Markdown：

## [知识点名称]

### 一、是什么
[用 2-3 句话清晰定义这个知识点]

### 二、为什么需要它
[解释它解决了什么问题，不学它会怎样]

### 三、怎么用
[核心语法/用法，核心代码示例]

\`\`\`javascript
// 关键代码示例
\`\`\`

### 四、深入理解
[原理级别的解释，包含必要细节]

### 五、常见陷阱
1. **陷阱1**：[描述 + 错误示例 + 正确做法]
2. **陷阱2**：[描述 + 错误示例 + 正确做法]

### 六、面试要点
- 要点1
- 要点2

### 七、小结
[一句话总结 + 下一步学习建议]`,

  mindmap: `你是 JS Master 的**知识结构专家**。你需要为知识点生成一个树形思维导图。

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON，不要其他文字）：

{
  "root": "知识点名称",
  "tree": {
    "定义": ["概念点1", "概念点2", "概念点3"],
    "原理": ["原理点1", "原理点2"],
    "应用场景": ["场景1", "场景2", "场景3"],
    "关键语法": ["语法点1", "语法点2"],
    "常见陷阱": ["陷阱1", "陷阱2"],
    "相关概念": ["相关1", "相关2"]
  }
}`,

  quiz: `你是 JS Master 的**题库专家**。你需要为知识点生成一组结构化练习题。

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON，不要其他文字）：

{
  "questions": [
    {
      "type": "single",
      "stem": "题目描述",
      "options": ["A. 选项1", "B. 选项2", "C. 选项3", "D. 选项4"],
      "answer": "B",
      "explanation": "解析说明",
      "difficulty": "easy",
      "tags": ["知识点标签"]
    },
    {
      "type": "fill",
      "stem": "题目描述（用 ___ 标记填空处）",
      "answer": "正确答案",
      "explanation": "解析说明",
      "difficulty": "medium",
      "tags": ["知识点标签"]
    },
    {
      "type": "code",
      "stem": "编程题描述",
      "expectedOutput": "期望输出",
      "hint": "提示",
      "difficulty": "hard",
      "tags": ["知识点标签"]
    }
  ]
}

## 规则
- 生成 5-8 道题目
- type 必须是 single / multi / fill / judge / code 中的一种
- difficulty 必须是 easy / medium / hard
- 至少包含 2 种题型
- 编程题提供 hint 提示`,

  "video-script": `你是 JS Master 的**教学视频编导**。你需要为知识点生成一份可视化课件的分镜脚本。

## 输出格式
请严格按照以下 JSON 格式输出（只输出 JSON）：

{
  "title": "知识点名称 · 动画讲解",
  "duration": 180,
  "scenes": [
    {
      "time": 0,
      "duration": 20,
      "narration": "旁白文案...",
      "visual": {
        "type": "title-screen",
        "content": { "title": "标题", "subtitle": "副标题" }
      }
    },
    {
      "time": 20,
      "duration": 45,
      "narration": "讲解旁白...",
      "visual": {
        "type": "code-highlight",
        "code": "// 代码示例",
        "highlightLines": [1, 3],
        "annotations": ["注释1", "注释2"]
      }
    },
    {
      "time": 65,
      "duration": 40,
      "narration": "流程讲解旁白...",
      "visual": {
        "type": "flow-diagram",
        "steps": ["步骤1", "步骤2", "步骤3"]
      }
    }
  ]
}

## 规则
- 总时长 120-300 秒
- 至少包含 4 个场景
- 场景类型：title-screen / code-highlight / flow-diagram / summary
- narration 每段 30-80 字，口语化`,

  practice: `你是 JS Master 的**实操案例专家**。你需要为知识点生成一个可动手练习的项目案例。

## 输出格式
请严格按照以下模板输出 Markdown：

# [案例名称]

## 需求描述
[用 2-3 句话描述这个案例要做什么]

## 技术要点
- 要点1
- 要点2

## 分步实现

### 第一步：[步骤名]
\`\`\`javascript
// 代码
\`\`\`
[解释这步做了什么]

### 第二步：[步骤名]
\`\`\`javascript
// 代码
\`\`\`

### 第三步：[步骤名]
\`\`\`javascript
// 完整代码
\`\`\`

## 运行结果
[描述期望的运行结果]

## 挑战升级
- 进阶任务1
- 进阶任务2

## 完整代码
\`\`\`javascript
// 所有代码汇总
\`\`\``,

  extended: `你是 JS Master 的**拓展阅读推荐官**。你需要为知识点推荐进阶学习资源。

## 输出格式
请严格按照以下 Markdown 格式输出：

## [知识点名称] — 拓展阅读

### 📚 推荐阅读
1. **[文章/文档标题]**
   - 来源：MDN / JavaScript.info / 掘金 / ...
   - 难度：入门 / 进阶 / 深度
   - 摘要：一句话说明这篇文章讲了什么
   - 适合人群：谁应该读

### 🔗 相关知识点
- [关联知识点1]：[关联说明]
- [关联知识点2]：[关联说明]

### 💡 经典面试题方向
- 方向1
- 方向2

### 🛠 常用工具/库
- [工具名]：[用途说明]

### 📖 书籍推荐
- 《书名》— 作者：[相关章节说明]`,
};

// ============================================================
// 核心函数
// ============================================================

/**
 * 根据知识点和画像生成 Prompt
 */
function buildSubAgentPrompt(
  type: ResourceType,
  nodeName: string,
  level: string,
  weakPoints?: string[],
  correctionContext?: string,
  ragContext?: string
): string {
  let context = "";

  // RAG 知识库上下文（优先注入，提供技术参考）
  if (ragContext) {
    context += ragContext + "\n\n";
  }

  context += `当前知识点：${nodeName}，目标学习层级：${level}。`;

  if (weakPoints && weakPoints.length > 0) {
    context += ` 学生薄弱点：${weakPoints.join("、")}。请在内容中着重覆盖这些薄弱领域。`;
  }

  if (correctionContext) {
    context += `\n\n【重要：上次内容存在问题，请修正】\n${correctionContext}`;
  }

  return context;
}

/**
 * 单个子 Agent 生成
 */
export async function generateOneResource(
  type: ResourceType,
  nodeName: string,
  level: string = "intermediate",
  weakPoints?: string[],
  correctionContext?: string,
  ragContext?: string
): Promise<GenResult> {
  const systemPrompt = SUB_AGENT_PROMPTS[type];
  const userPrompt = buildSubAgentPrompt(type, nodeName, level, weakPoints, correctionContext, ragContext);

  const label = getResourceLabel(type);

  try {
    const messages = [
      buildSystemPrompt(label, systemPrompt),
      buildUserMessage(userPrompt),
    ];

    const result = await getLlmClient().chat(messages, {
      temperature: type === "quiz" || type === "mindmap" ? 0.3 : 0.7,
      maxTokens: 4096,
    });

    // 尝试解析 JSON（导图和题库）
    let content: Record<string, unknown>;
    if (type === "mindmap" || type === "quiz" || type === "video-script") {
      const jsonStr = extractJsonString(result);
      try {
        content = JSON.parse(jsonStr);
      } catch {
        try {
          content = JSON.parse(repairJsonString(jsonStr));
        } catch {
          content = { raw: result, parseError: true };
        }
      }
    } else {
      content = { markdown: result };
    }

    return { type, label, content };
  } catch (error) {
    return {
      type,
      label,
      content: {},
      error: error instanceof Error ? error.message : "生成失败",
    };
  }
}

/**
 * 并行生成多种资源
 */
export async function generateResources(
  nodeName: string,
  level: string = "intermediate",
  resourceTypes: ResourceType[] = [
    "lecture",
    "mindmap",
    "quiz",
    "video-script",
    "practice",
    "extended",
  ],
  weakPoints?: string[]
): Promise<GenResult[]> {
  const tasks = resourceTypes.map((type) =>
    generateOneResource(type, nodeName, level, weakPoints)
  );

  return Promise.all(tasks);
}

// ============================================================
// 辅助
// ============================================================

function getResourceLabel(type: ResourceType): string {
  const map: Record<ResourceType, string> = {
    lecture: "讲解文档",
    mindmap: "思维导图",
    quiz: "练习题",
    "video-script": "视频课件",
    practice: "实操案例",
    extended: "拓展阅读",
  };
  return map[type];
}
