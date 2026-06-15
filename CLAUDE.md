# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

**JS Master** — 第十五届中国软件杯大赛 A 组参赛项目。基于讯飞星火大模型 + 多智能体协同的个性化 JavaScript 学习系统，学生端 + 教师端双端 Web 应用。

**初赛截止**: 2026/6/30（还剩 20 天）· **出题企业**: 科大讯飞 · **技术栈**: Next.js 14 + TypeScript + TailwindCSS + shadcn/ui + ECharts 5 + 🆕 Agent Runtime (自研) + ChromaDB (Docker) + 🆕 RAG 全量激活 + 🆕 Docker 全栈部署

## 常用命令

```bash
# 开发（每次启动前必须清缓存！）
Remove-Item -Recurse -Force .next    # PowerShell
npm run dev

# 构建
npm run build

# 类型检查
npx tsc --noEmit

# 星火 API 连通性测试
npx tsx scripts/test-spark.ts

# 数据库
npm run db:seed       # 种子数据（2 用户 + 18 知识点）
npm run db:studio     # Prisma 可视化管理
npx prisma db push    # 同步 schema（无 migrations 目录）

# ChromaDB 向量数据库（开发环境单独启动）
docker-compose up -d chroma   # 启动 ChromaDB（端口 8000）
npx tsx scripts/seed-rag.ts   # 灌入 RAG 种子数据（191 条向量）
docker-compose down chroma    # 停止 ChromaDB

# 🆕 Docker 全栈部署（MySQL + ChromaDB + Next.js）
docker compose up -d --build  # 构建并启动全部三服务（首次）
docker compose up -d app      # 仅重建 app（代码修改后）
docker compose exec app npx tsx scripts/seed-rag.ts  # 容器内灌入 RAG 向量
docker compose logs -f app    # 查看 app 日志
docker compose down           # 停止全部服务（保留数据卷）
docker compose down -v        # 停止并删除数据卷（⚠️ 清空数据库）
```

## 架构要点

### 多智能体系统 (13 个 Agent) + LLM 接缝

```
┌── 学生侧 ──────────────────────────┐
│ Profiler(画像) / Planner(路径)      │
│ Tutor(辅导) / Evaluator(项目评价)    │
├── 教师侧 ──────────────────────────┤
│ CourseManager / ClassAnalyst         │
│ Bridge(推送补救) / ReportWriter(报告) │
├── 共享层 ──────────────────────────┤
│ GenOrchestrator → 6子Agent          │
│   (讲义/导图/题库/视频/实操/拓展)      │
│ Guardian → 双Agent校验(事实+安全)    │
│ Analyzer → 预习数据分析(学情增量)     │
│ Evaluator → 3函数: AI初评/综合反馈/  │
│   个性化项目指导书生成                │
├── LLM 接缝 ────────────────────────┤
│ LlmClient 接口 (src/server/llm/client.ts) │
│   ├── SparkLlmClient (生产适配器)     │
│   └── FakeLlmClient  (测试适配器)     │
│ 所有 Agent 通过 getLlmClient().chat() │
│ 调用 LLM，不直接依赖 sparkChat       │
└────────────────────────────────────┘
```

**全部就绪**：Bridge Agent（推送补救练习包，2026/6/3 修复 JSON 解析）、ReportWriter Agent（教师自定义学习报告生成）。

**2026/6/4 架构深化**：引入 LlmClient 接缝（7个Agent可测试）、合并 JSON 工具到 `agents/utils.ts`（消除136行重复代码）、提取数据访问层 `src/server/data/`（profiles/learning/knowledge）、创建 `useSSEStream` Hook（消除7份内联SSE reader循环）、删除死代码 `orchestrator.ts`（203行，零消费者）。

**2026/6/4 多智能体运行时重构 🔥**：引入真正的 Agent Runtime，将 13 个"prompt字符串"重构为真正的智能体实例协作系统：

```
src/server/agents/runtime/     ← 🆕 多智能体运行时基础
├── types.ts        AgentIdentity / AgentContext / AgentResult / Blackboard / MessageBus / WorkflowDefinition
├── base.ts         BaseAgent 抽象类 — think()/thinkOne()/thinkWithRetry()/tell()/ask()/broadcast()/read()/write()
├── blackboard.ts   会话级命名空间键值存储 — 智能体间通过黑板共享上下文
├── bus.ts          MessageBus — publish/subscribe/request-reply + 消息上限(500条)防内存泄漏
├── orchestrator.ts Orchestrator — spawn()/spawnParallel(Semaphore,3并发)/runWorkflow() 编排引擎 + 🆕 Semaphore类
└── index.ts

src/server/agents/collaborative/  ← 🆕 4 大协作智能体
├── guardian.ts           GuardianAgent — 双通道(A/B)并行审查 + fail-closed异常安全 + MessageBus交叉验证
├── gen-orchestrator.ts   GenOrchestratorAgent + ResourceAgent — 并行spawn 6子Agent + Guardian校验 + 定向修正(仅修问题资源)
├── learning-pipeline.ts  LearningPipelineAgent + 4子Agent — Analyzer→Profiler→Planner→Bridge 黑板接力管道(统一parseJsonFromReply)
├── evaluation-panel.ts   EvaluationPanelAgent + 5子Agent — 4维并行评审 + 真正共识重评(分歧>30触发) + 综合评价
├── report-writer.ts      ReportWriterAgent — 学习报告生成(individual/class/comparison)
└── index.ts              createAgentFactory() — 统一注册所有智能体类型
```

**关键区别**：旧代码中 Agent 文件零相互 import（每个函数独立调 LLM），新运行时中 Agent 通过 MessageBus 通信 + Blackboard 共享上下文 + Orchestrator 编排执行。`/api/agent/generate` 已从顺序 for 循环改为 `Promise.allSettled` 并行生成 6 种资源。

### 共享工具模块

| 模块 | 位置 | 用途 |
|------|------|------|
| `agents/utils.ts` | `src/server/agents/` | `extractJsonString` / `repairJsonString` / `clamp` / `parseJsonFromReply` — 全部协作Agent共用(消除5份私有parseJsonReply) |
| `agents/runtime/` | `src/server/agents/runtime/` | 🆕 BaseAgent(超时+重试) / Blackboard / MessageBus(上限) / Orchestrator(Semaphore) — 多智能体运行时 |
| `agents/collaborative/` | `src/server/agents/collaborative/` | 🆕 4 大协作智能体 + 15 子 Agent — 真多智能体协同 |
| `llm/client.ts` | `src/server/llm/` | `LlmClient` 接口 (`chat()` + `chatStream()` + 🆕 `timeoutMs`) + `SparkLlmClient` / `getLlmClient()` / `setLlmClient()` |
| `llm/fake-client.ts` | `src/server/llm/` | `FakeLlmClient` — 测试用适配器（`when(keyword, reply)` 链式API，🆕 支持 `chatStream()`） |
| `logger.ts` 🆕 | `src/server/` | 统一日志模块 — 时间戳/级别/模块/请求ID，dev彩色prod JSON |
| `MarkdownContent.tsx` 🆕 | `src/components/shared/` | 结构化 Markdown 渲染（代码块/标题/列表/粗体/段落），替代6个replace正则链 |
| `ErrorBoundary.tsx` 🆕 | `src/components/shared/` | 全局错误边界 — 崩溃→友好提示+重试/刷新，包裹在 layout.tsx |
| `useSSEStream.ts` | `src/hooks/` | React Hook — SSE流读取 + 🆕 断线重连(指数退避,最多3次) + `retryCount` |
| `data/profiles.ts` | `src/server/data/` | `getStudentKnowledgeScores` / `getStudentProfile` / `extractWeakPoints` |
| `data/learning.ts` | `src/server/data/` | `recordLearningEvent` — 统一学习行为记录 |
| `data/knowledge.ts` | `src/server/data/` | `getNodeInfo` / `getClassAverages` — 替换10+处重复查询 |
| `rag/chunker.ts` | `src/server/rag/` | 文本分块器 — 18个知识点 → 191个可检索块（300字/块,中文bigram分词） |
| `rag/lightweight-embedder.ts` 🆕 | `src/server/rag/` | 轻量级哈希投影嵌入（中文bigram+FNV-1a+TF-IDF+L2归一化,384维,零ONNX依赖） |
| `rag/vector-store.ts` | `src/server/rag/` | ChromaDB 向量存储客户端 — `initCollection` / `indexAll` / `search` / `indexSingleNode` |
| `rag/retriever.ts` | `src/server/rag/` | `retrieveRelevantContext()` — 语义搜索 + 上下文拼接（供 `/api/agent/generate` 使用） |

### 数据模型 (8 表)

| 表 | 用途 |
|----|------|
| User | 用户（student/teacher） |
| StudentProfile | 6维画像 + knowledgeScores JSON |
| KnowledgeNode | 18个JS知识点 |
| GeneratedResource | AI生成的6种资源 |
| LearningRecord | 学习行为事件日志（14种Action） |
| Exercise + ExerciseAttempt | 题库 + 答题记录 |
| **PreviewSession** 🆕 | 预习会话容器（对话/题目/总结/AI分析/教师覆盖） |
| **ProjectSession** 🆕 | 项目会话容器（指导书/代码/标注/报告/AI初评/教师评分/综合反馈） |

`PreviewSession` → `ProjectSession` 通过 `previewSessionId` 关联，形成完整教学链路。

### 页面路由 (11 页 + 3 骨架屏 🆕)

| 路由 | 说明 | 状态 |
|------|------|------|
| `/login` | 双卡片身份选择 | ✅ |
| `/student` | 三栏工作台 + 右栏Tab(对话/项目/资源) + 🆕 课程入口横幅 + 真实学习路径 + onboarding快捷提问 + 移动端真实切换 | ✅ ECharts + 🆕 loading.tsx |
| `/student/course` 🆕 | 课程入口 → 自动跳转到当前进度节点 | ✅ |
| `/student/course/[nodeId]` 🆕 | 结构化课程播放器：侧边目录 + 三Tab讲义 + 交互编码沙箱 + 课程专属AI助教 + 三步关卡(读→练→验) | ✅ |
| `/student/knowledge-graph` | ECharts力导向图 — 锁定/推荐/掌握/进度状态 | ✅ ECharts + 🆕 loading.tsx + 🆕 SSE统一 |
| `/student/project/[id]` 🆕 | 三栏项目开发：指导书/代码/报告/助手 + 🆕 键盘快捷键(Ctrl+S/Ctrl+Enter) + 移动端适配 | ✅ |
| `/teacher` | 三Tab(仪表盘+预习管理+项目评价) — ECharts热力图 + 🆕 推送确认弹窗 + 真实姓名 | ✅ ECharts + 🆕 loading.tsx |
| `/teacher/student/[id]` | 学生详情：画像+雷达图+知识点对比+预习历史+项目历史+时间线 | ✅ ECharts |
| `/teacher/preview/student/[id]` 🆕 | 预习详情：原始数据/AI分析/教师覆盖 | ✅ |
| `/teacher/project/[id]` 🆕 | 项目评分：AI初评参考/4维评分/综合反馈 | ✅ |

### API 路由 (39 条)

**原有 (7条)**：chat(SSE) / generate(SSE) / knowledge/graph / teacher/stats / teacher/students / teacher/student/[id] / teacher/heatmap

**新增 (32条)**：

| 路由 | 协议 | 用途 |
|------|------|------|
| `/api/teacher/settings` | GET/PUT | 班级教学进度指针（JSON文件） |
| `/api/knowledge/content` | GET | 知识点静态内容(图解+文字+代码) |
| `/api/knowledge/recommend` | GET | 推荐学习节点(前置掌握+近进度) |
| `/api/teacher/preview/generate` | SSE | 3层×5资源+1共享导图=16份并行生成 |
| `/api/teacher/preview/resources` | GET | 已生成预览资源(按tier分组) |
| `/api/teacher/preview/publish` | POST | 发布预习资源 |
| `/api/teacher/preview/overview` | GET | 班级预习统计(提交/掌握/薄弱点) |
| `/api/teacher/preview/student/[id]` | GET/PUT | 预习详情+教师覆盖 |
| `/api/student/preview/start` | POST | 创建PreviewSession+分层资源 |
| `/api/student/preview/chat` | SSE | 苏格拉底式引导对话 |
| `/api/student/preview/submit` | POST | 提交预习→Analyzer分析→学情更新 |
| `/api/student/preview/session` | GET | 预习会话历史 |
| `/api/student/knowledge/verify` | SSE | "我已掌握"AI验证对话 |
| `/api/student/project/start` | POST | 创建ProjectSession+个性化指导书 |
| `/api/student/project/[id]/guide` | GET | 项目指导书 |
| `/api/student/project/[id]/mark-code` | POST | 标记不懂代码行 |
| `/api/student/project/[id]/upload` | POST | 文件上传(uploads/projects/) |
| `/api/student/project/[id]/submit` | POST | 提交报告→AI初评(异步) |
| `/api/student/project/[id]` | GET | 项目详情 |
| `/api/student/projects` | GET | 项目历史列表 |
| `/api/student/assistant/code` | SSE | 代码助手(Debug/优化/解释) |
| `/api/teacher/projects/overview` | GET | 班级项目总览 |
| `/api/teacher/projects/[id]` | GET/PUT | 项目详情/教师4维评分 |
| `/api/teacher/projects/[id]/feedback` | POST | 触发生成AI综合评价 |
| `/api/teacher/push` 🆕 | POST | Bridge Agent 生成推送补救练习包 |
| `/api/teacher/report` 🆕 | POST | ReportWriter Agent 生成学习报告 |
| `/api/agent/chat` 🆕 | POST | 通用 Agent 对话（SSE，支持 `{ init: true }` AI 主动破冰） |
| `/api/agent/generate` 🆕 | POST | 通用 Agent 资源生成（非流式） |
| `/api/student/course/chat` 🆕 | SSE | 课程专属 AI 助教 — tutor(答疑+RAG) / verify(苏格拉底验证) 双模式 |
| `/api/student/course/progress` 🆕 | GET/PUT | 课程三步进度读写(读讲义/挑战完成/验证通过) |
| `/api/student/course/challenges` 🆕 | GET | 返回指定知识点的编码挑战题目(27道,覆盖18节点) |
| `/api/student/course/judge` 🆕 | POST | AI 评判编码挑战 — LLM 评审代码 vs 题目要求，返回 {passed, score, feedback} |

### 完整教学闭环数据流

```
教师设进度 → 分层资源生成(星火) → 预览 → 发布
  ↓
学生看图谱(锁定/推荐) → 开始预习 → 苏格拉底对话(SSE)
  → 提交(题目+总结) → Analyzer Agent → 6维学情增量更新
  ↓
学生开始项目 → 个性化指导书(星火,基于knowledgeScores)
  → 开发(在线编辑/标记不懂/上传/代码助手)
  → 提交报告 → Evaluator初评(4维) → 教师评分(可参考AI)
  → AI综合评价生成 → 学情再次更新
  ↓
教师查看: 预习总览/项目总览/单学生全景(画像+雷达图+预习+项目+时间线)
```

### 数据层补充

- **班级设置**: `data/class-settings.json` — `currentKnowledgeNodeId` + `publishedPreviewId`（原子写入）
- **静态内容**: `data/knowledge-node-content.json`（71KB，18节点×3部分：diagram + explanation + codeExample）
- **文件上传**: `uploads/projects/{sessionId}/`（Base64 不入库，只存文件路径）
- **学生分层**: 基于StudentProfile 6维总分 → basic(<40)/standard(40-70)/challenge(>70)
- **知识图谱状态**: 锁定(进度之后,灰色)/可学(正常)/已掌握(绿色✓)/推荐(脉冲⭐)/当前进度(📖)
- **ChromaDB 向量库**: Docker 容器 `chromadb/chroma:latest`，端口 8000，cosine 相似度，191 条向量（18 节点×3 字段分块），嵌入函数 `LightweightEmbeddingFunction`（384 维哈希投影，零 ONNX 依赖）

### 外部服务 & Docker 部署 (docker-compose.yml) 🆕

| 服务 | 镜像 | 容器端口→宿主机端口 | 用途 |
|------|------|----------------------|------|
| app | 本地构建 (Dockerfile) | 3000→3001 | Next.js 14 生产服务器（`next start`） |
| db | mysql:8.0 | 3306→3307 | MySQL 数据库（`prisma db push` 同步表结构） |
| chroma | chromadb/chroma:latest | 8000→8001 | 向量数据库 — RAG 知识检索，cosine 相似度 |

**端口映射说明**：为避免与本地开发环境冲突（3000/3306/8000 常被 dev 占用），Docker 容器对外暴露 3001/3307/8001。如需改回标准端口，编辑 `docker-compose.yml` 左边端口号。

**数据持久化**：
- `mysqldata` Docker Volume — MySQL 数据（`docker compose down -v` 会删除）
- `chromadata` Docker Volume — ChromaDB 向量数据
- `./data:/app/data` — 宿主绑定挂载（课程进度、班级设置等 JSON 文件）
- `./uploads:/app/uploads` — 宿主绑定挂载（项目文件上传）

**启动流程**：(1) MySQL 容器 → 健康检查 → (2) `docker-entrypoint.sh` 等待 MySQL + `prisma db push` + 空库自动种子 → (3) `next start`。首次部署后需手动执行 `docker compose exec app npx tsx scripts/seed-rag.ts` 灌入 191 条 RAG 向量。

**关键文件**:
- `Dockerfile` — 多阶段构建 (base → builder → runner)，`prisma generate` 在 runner 阶段重跑
- `docker-compose.yml` — 三服务编排，`env_file: .env` 注入星火凭证
- `docker-entrypoint.sh` — 启动脚本，等待 MySQL 就绪 + 同步表 + 种子检测
- `.dockerignore` — 排除 `.next`/`node_modules`/`.env`/`.git`

## 关键文件索引

```
src/server/llm/
├── ws-client.ts            # 零依赖 TlsWebSocket — 永不用 npm ws 包
├── spark.ts                # sparkChat / sparkChatStream / buildSystemPrompt
├── client.ts               # 🆕 LlmClient 接口 (chat/chatStream + 🆕 timeoutMs) + SparkLlmClient + getLlmClient/setLlmClient
├── fake-client.ts          # 🆕 FakeLlmClient 测试适配器（when().chat() 链式API）
src/server/
├── logger.ts               # 🆕 统一日志 — 时间戳/级别/模块/请求ID (替换44处裸console)
src/server/agents/
├── utils.ts                # 🆕 extractJsonString / repairJsonString / clamp / parseJsonFromReply（全部协作Agent共用,消除5份私有实现）
├── runtime/                # 🔥 多智能体运行时 — BaseAgent(超时+重试) / Blackboard / MessageBus(上限) / Orchestrator(Semaphore)
│   ├── types.ts            # AgentIdentity / AgentContext / AgentResult / WorkflowDefinition / OrchestratorEvent
│   ├── base.ts             # BaseAgent — think()(超时) / thinkWithRetry()(指数退避) / tell()/ask()/broadcast()/read()/write()
│   ├── blackboard.ts       # 命名空间键值存储 — 智能体间共享上下文
│   ├── bus.ts              # MessageBus — publish/subscribe/request-reply + 🆕 500条上限防内存泄漏
│   ├── orchestrator.ts     # Orchestrator — spawn()/spawnParallel(Semaphore,默认3并发)/runWorkflow() + 🆕 Semaphore类
│   └── index.ts
├── collaborative/          # 🔥 4 大协作智能体 + 15 子 Agent — 真正的多智能体协同
│   ├── guardian.ts         # GuardianAgent — 双通道(A/B)并行审查 + 🆕 fail-closed异常安全 + MessageBus交叉验证
│   ├── gen-orchestrator.ts # GenOrchestratorAgent + 6 ResourceAgent — 并行生成 + Guardian校验 + 🆕 定向修正(仅问题资源)
│   ├── learning-pipeline.ts # LearningPipelineAgent + 4子Agent — Analyzer→Profiler→Planner→Bridge 黑板接力(统一parseJsonFromReply)
│   ├── evaluation-panel.ts # EvaluationPanelAgent + 5子Agent — 4维并行评审 + 🆕 真正共识重评(分歧>30) + 综合评价
│   ├── report-writer.ts    # ReportWriterAgent — 学习报告生成(individual/class/comparison)
│   └── index.ts            # createAgentFactory() — 统一注册 17 种智能体类型
├── profiler.ts             # 画像 Agent (稳定实现, API路由在用)
├── planner.ts              # 路径规划 Agent (稳定实现, API路由在用)
├── tutor.ts                # 辅导 Agent (system prompt, API路由在用)
├── guardian.ts             # 校验 Agent (稳定实现, API路由在用)
├── gen-orchestrator.ts     # 6子Agent编排 (稳定实现, API路由在用)
├── analyzer.ts             # 预习分析 → 6维增量
├── evaluator.ts            # 3函数: 初评/反馈/指导书
├── bridge.ts               # 🆕 教师推送补救包
├── report-writer.ts        # 🆕 教师自定义学习报告生成
src/server/data/            # 🆕 数据访问层
├── profiles.ts             # getStudentKnowledgeScores / getStudentProfile / extractWeakPoints
├── learning.ts             # recordLearningEvent（统一学习行为记录，替换7处重复）
├── knowledge.ts            # getNodeInfo / getClassAverages（替换10+处节点查找 + 3处班级平均计算）
src/server/rag/             # 🆕 RAG 管线（ChromaDB 向量检索）
├── chunker.ts              # 文本分块器 — 18节点 → 191块（300字/块，中文bigram分词）
├── lightweight-embedder.ts # 🆕 轻量级嵌入函数（FNV-1a 哈希投影，384维，零 ONNX 依赖）
├── vector-store.ts         # ChromaDB 客户端 — initCollection / indexAll / search / indexSingleNode
├── retriever.ts            # retrieveRelevantContext() — 语义搜索 + 上下文拼接
├── embedder.ts             # EmbeddingProvider 接口定义（备用，当前未使用）
src/server/knowledge/
├── graph.ts                # 知识图谱加载 + calculateLearningPath()
├── content.ts              # 🆕 知识点静态内容加载器
src/server/settings/
└── class-settings.ts       # 🆕 班级设置原子读写 + 校验
src/hooks/
└── useSSEStream.ts         # 🆕 共享 SSE 流读取 Hook + 🆕 断线重连(指数退避,最多3次,retryCount)
src/stores/
├── authStore.ts            # 登录状态 + persist
├── studentStore.ts         # 画像/资源/消息 + previewSession + 🆕 persist(persist,画像+评分持久化)
├── teacherStore.ts         # 统计/学生/热力图 + settings/preview/project（含fetch方法，使用共享apiGet）
src/lib/
├── utils.ts                # cn/getLevelLabel/getLevelColor/formatDate等
├── api.ts                  # apiPost/apiGet/createSSEStream + sendSSE/SSE_HEADERS
src/components/
├── shared/
│   ├── Navbar.tsx            # 顶部导航 + 🆕 登出确认弹窗
│   ├── ErrorBoundary.tsx     # 🆕 全局错误边界 — 崩溃→友好提示+重试/刷新（包裹在 layout.tsx）
│   ├── MarkdownContent.tsx   # 🆕 结构化 Markdown 渲染 — 代码块/标题/列表/粗体（替代散落各处的replace正则链）
│   └── ThemeProvider.tsx      # 暗色模式切换
├── knowledge/
│   ├── ContentPanel.tsx    # 🆕 锁定节点静态内容(图解/文字/代码三Tab)
│   ├── VerifyDialog.tsx    # 🆕 "我已掌握"AI验证对话框（已迁移到 useSSEStream Hook）
│   ├── EChartsKnowledgeGraph.tsx # 🆕 力导向图(替换硬编码SVG)
│   └── EChartsRadar.tsx    # 🆕 6维雷达图(学生vs班级)
├── student/
│   ├── PreviewChatPanel.tsx # 🆕 预习对话面板(资料+SSE聊天)
│   ├── ProjectWorkspace.tsx # 🆕 三栏开发界面 + 🆕 键盘快捷键(Ctrl+S/Ctrl+Enter) + 移动端适配
│   ├── CodeEditor.tsx      # 🆕 在线编辑器(行号+标注)
│   ├── CodeAssistant.tsx   # 🆕 代码助手(Debug/优化/解释)
│   ├── ProjectReportForm.tsx # 🆕 4章节报告表单
│   ├── ProjectHistory.tsx  # 🆕 项目历史列表
│   ├── CodeSandbox.tsx     # 🆕 iframe JS 执行沙箱 + 判题(精确匹配/AI判题)
│   ├── CourseLecture.tsx   # 🆕 课程讲义面板（3 Tab：讲解/图解/代码 + 已读追踪）
│   ├── CourseTOC.tsx       # 🆕 侧边课程目录 + 三步进度 + 搜索
│   └── CourseTutor.tsx     # 🆕 课程专属 AI 助教（tutor/verify 双模式）
├── teacher/
│   ├── PreviewPanel.tsx    # 🆕 教师预览面板(3层+生成+发布)
│   ├── PreviewOverviewCard.tsx # 🆕 预习统计卡片
│   ├── ProjectReviewCard.tsx # 🆕 项目评分面板(4维+AI对比) + 🆕 dark模式适配
│   └── EChartsHeatmap.tsx  # 🆕 班级知识点热力图
src/app/
├── student/
│   ├── course/
│   │   ├── page.tsx        # 🆕 课程入口 — 自动跳转到当前进度节点
│   │   └── [nodeId]/
│   │       └── page.tsx    # 🆕 课程播放器主页面（三栏 + 三步关卡流程）
│   └── loading.tsx         # 🆕 三栏骨架屏
├── student/knowledge-graph/
│   └── loading.tsx         # 🆕 图谱骨架屏
├── teacher/
│   └── loading.tsx         # 🆕 仪表盘骨架屏
data/
├── knowledge-graph.json    # 18节点+prerequisites
├── knowledge-node-content.json # 🆕 18节点静态内容(71KB)
├── course-challenges.json  # 🆕 27道编码挑战(覆盖18节点,80%精确匹配+20%AI判题)
└── class-settings.json     # 🆕 教学进度指针
├── course-progress/        # 🆕 课程进度目录（每用户一个 JSON 文件）
uploads/
└── projects/               # 🆕 项目文件上传目录
Dockerfile                  # 🆕 多阶段构建 (base→builder→runner) + prisma generate + entrypoint
docker-compose.yml          # 🆕 三服务编排 (app/db/chroma) + 端口映射避免dev冲突
docker-entrypoint.sh        # 🆕 启动脚本 — 等待MySQL/prisma db push/空库种子
.dockerignore               # 🆕 排除 .next/node_modules/.env/.git
```

## ⚠️ 关键踩坑

1. **禁止使用 `npm ws` 包**。它是 C++ 原生模块，Next.js webpack 永远无法打包。所有 WebSocket 连接必须通过 `src/server/llm/ws-client.ts` 的 `TlsWebSocket` 类。

2. **每次改完服务端依赖后删 `.next` 再启动**，否则 webpack 缓存可能加载旧代码。

3. **退出 dev 服务器必须 Ctrl+C**，直接关终端会残留僵尸进程占端口。用 `npx kill-port 3000 3001 3002` 清理。

4. **用户使用 PowerShell**，给命令时用 PowerShell 语法（`Remove-Item -Recurse -Force`，不用 `rm -rf`）。

5. **`.env` 已包含真实星火 API 凭证**，不要提交到 git。

6. **数据库是 MySQL 8.0**（不是 PostgreSQL）。`prisma db push` 同步 schema（无 migrations 目录）。

7. **所有教师端 API 返回真实数据，无 Mock**。

8. **Prisma Json 字段**返回 `any` 类型，读取时用 `(xxx as Record<string, X>)` 断言。

9. **ECharts 类型**与 echarts 5.5.x 不完全匹配，用 `any` 类型避免编译错误。

10. **AI 返回 JSON 可能含未转义控制字符**。星火大模型生成的长文本 JSON（如 markdown 讲义、代码示例）经常包含 literal `\n` `\t` 而非 `\\n` `\\t`，`JSON.parse` 报 `Unterminated string`。解决方案：使用 `src/server/agents/utils.ts` 的 `repairJsonString()` 状态机（2026/6/4 已集中到共享模块，不再散落在 bridge/report-writer 中）。

11. **新增 Agent 或需要 LLM 调用时，必须走 `getLlmClient().chat()`，禁止直接 `import { sparkChat }`**。原因：直接 import 硬编码了星火适配器，使 Agent 无法测试。`LlmClient` 接缝（`src/server/llm/client.ts`）允许测试时注入 `FakeLlmClient`。已有 7 个 Agent 遵循此模式。

12. **JSON 提取统一用 `extractJsonString()` / `parseJsonFromReply()`**。不要在新的 Agent 中手写 `reply.match(/```json.../)` / brace-matching / JSON.parse 的三明治代码。`src/server/agents/utils.ts` 已提供标准实现：先代码块提取 → 裸花括号兜底 → repairJsonString 修复 → 解析。

13. **数据查询走 `src/server/data/`**。不要在路由中直接写 `prisma.studentProfile.findUnique` + `as Record<string, X>` 断言。已有封装：`getStudentKnowledgeScores()`（11处 → 1处）、`recordLearningEvent()`（7处 → 1处）、`getNodeInfo()`（10+处 → 1处）、`getClassAverages()`（3处 → 1处）。新增数据访问模式时先在 `data/` 目录添加函数。

14. **前端 SSE 流读取走 `useSSEStream` Hook**。不要在组件中手写 `reader.read()` / `TextDecoder` / `buffer.split("\n")` / `data:` 前缀剥离循环。`src/hooks/useSSEStream.ts` 返回 `{ isStreaming, error, clearError, startStream, abort }`。VerifyDialog 已完成迁移。

15. 🔥 **新增智能体必须继承 `BaseAgent`**，禁止再写独立函数 + 直接调 `getLlmClient().chat()` 的模式。`BaseAgent` 提供：`think()`（LLM 调用唯一入口）、`tell()/ask()/broadcast()`（智能体间通信）、`read()/write()`（黑板共享上下文）。子类只需实现 `systemPrompt` getter + `execute(input)` 方法。使用 `Orchestrator.spawn()` 运行，通过 `createAgentFactory()` 注册。

16. 🔥 **API 路由必须防护 `req.json()`**。所有 `POST` 路由必须用 try/catch 包裹 `await req.json()`，返回 400 而非让 Next.js 返回 500。空 body、非 JSON body、缺失字段 → 400。2026/6/4 已修复 7 个路由。

17. 🔥 **Prisma update 前必须检查记录是否存在或被 upsert 替代**。`studentProfile.update()` 在 profile 不存在时抛 `RecordNotFound`。解决方案：用 `upsert`（`create` + `update`）。2026/6/4 已修复 `student/knowledge/verify` 和 `student/preview/submit` 两处。

18. 🔥 **新增 LlmClient 实现需同时实现 `chat()` 和 `chatStream()`**。2026/6/4 `LlmClient` 接口新增 `chatStream()` 方法（AsyncGenerator），`SparkLlmClient` 委托 `sparkChatStream()`，`FakeLlmClient` 逐字符 yield。

19. 🔥 **LLM 调用自带超时保护和重试机制**。BaseAgent.think() 已内置 Promise.race 超时（默认 60s），thinkWithRetry() 提供指数退避重试（最多 2 次）。关键路径（Guardian、资源生成）应使用 thinkWithRetry() 而非 thinkOne()。2026/6/8 新增。

20. 🔥 **Guardian 审查异常时 fail-closed（拒绝通过）**。catch 块不再静默放行（旧行为：pass:true/score:100），改为 pass:false/score:0 + 记录错误日志。上层可通过 enableGuardian=false 跳过校验。2026/6/8 修复。

21. 🔥 **JSON 解析统一用 parseJsonFromReply()，不要手写 try/catch 三明治**。`agents/utils.ts` 已导出泛型版本：`parseJsonFromReply<T>(reply, fallback)`。2026/6/8 已消除 learning-pipeline.ts 中 3 份私有 parseJsonReply + guardian.ts + evaluation-panel.ts 各 1 份，全部替换为一行调用。

22. 🔥 **Orchestrator.spawnParallel() 受 Semaphore 限制，默认最大 3 并发**。防止向星火 API 同时发起过多 WebSocket 连接被限流。2026/6/8 新增。

23. 🔥 **API 路由用 logger 替代 console.***。`import { logger } from "@/server/logger"` → `logger.info/warn/error(module, message, data?)`。开发环境彩色输出，生产环境 JSON 格式。2026/6/8 新增。

24. 🔥 **关键写入端点需幂等保护**。`/api/agent/generate` 10s 内相同(nodeId+level)请求返回 429；`/api/student/preview/submit` 已提交会话返回 200+缓存结果。2026/6/8 新增。

25. 🔥 **SSE 流使用 useSSEStream.startStream(url, body, onEvent, maxRetries=3) 自动重连**。非 AbortError 时指数退避重试，最大 3 次。2026/6/8 新增。

26. 🔥 **学习路径必须接入真实数据，禁止硬编码节点**。`LearningPath` 组件通过 `/api/knowledge/graph` 获取真实图谱节点列表，基于 `knowledgeScores` 计算 done/current/next 状态。2026/6/8 修复。

27. 🔥 **教师端表格必须显示学生姓名而非 userId**。后端 API（preview/overview、projects/overview）需查询 User 表补全 `userName` 字段，前端显示 `userName || userId` 降级。2026/6/8 修复。

28. 🔥 **移动端底部导航必须用 useState 真正切换面板**，禁止只 dispatch CustomEvent 空壳。2026/6/8 修复。

29. 🔥 **教师推送操作必须弹出确认弹窗**，展示目标学生姓名、推送说明，确认后才调用 Bridge Agent。防止误操作。2026/6/8 新增。

30. 🔥 **Markdown 渲染用 `<MarkdownContent text={...} />` 组件**，禁止在组件中手写 `.replace(/^### .../gm,...)` 正则链。`src/components/shared/MarkdownContent.tsx` 支持代码块、标题、列表、粗体、段落。2026/6/8 新增。

31. 🔥 **全局 Error Boundary 包裹在 layout.tsx 的 children 外层**。任何组件崩溃不会导致整页白屏，而是显示友好错误提示 + 重试/刷新按钮。新增组件用 `@/components/shared/ErrorBoundary`。2026/6/8 新增。

32. 🔥 **Radix ScrollArea 在 flex 布局中滚动失效，用原生 overflow-y-auto 替代**。Radix 的三层嵌套（Root overflow-hidden → Viewport h-full → content）在 flex 布局中高度传递链被打断，Viewport 的 `h-full` 等于 content 高度，永不触发滚动。解决方案：父容器 `overflow-hidden` → 内容区 `<div className="overflow-y-auto min-h-0">`。`min-h-0` 是关键——flex 子元素默认 `min-height: auto` 阻止收缩。2026/6/9 修复 ContentPanel + 查看结果弹窗。

33. 🔥 **Docker Hub 国内被墙，必须配 registry-mirrors**。`docker-compose pull` 报 `dial tcp 98.159.108.57:443: connectex: A connection attempt failed`。解决方案：Docker Desktop → Settings → Docker Engine → 添加 `"registry-mirrors": ["https://docker.m.daocloud.io"]` → Apply & Restart。2026/6/10 新增。

34. 🔥 **chromadb-default-embed 依赖 120MB ONNX 模型，安装极慢且易失败**。`chromadb` npm 包的 `DefaultEmbeddingFunction` 在 `collection.add()` 时触发 `chromadb-default-embed` 动态 import，进而下载 ONNX 模型文件。解决方案：使用自研 `LightweightEmbeddingFunction`（中文 bigram + FNV-1a 哈希 + TF-IDF 压缩 + L2 归一化，384 维），传给 `ChromaClient.getOrCreateCollection({ embeddingFunction })`，完全绕过 chromadb-default-embed。2026/6/10 新增。

35. 🔥 **ifram sandbox 判题必须用独立 fakeConsole 捕获输出，禁止复用全局 console**。两个陷阱：(a) `run_test` 旧代码只在 catch 块发 `test_result`，成功路径静默 → judgeResults 永远为空；(b) 多个测试用例共享同一个全局 console 会导致输出交叉污染。解决方案：每个测试用例创建独立 `fakeConsole` → `new Function("console", code)(fakeConsole)` 注入 → 取最后一行输出与 `expectedOutput` 标准化 JSON 比较 → 逐条 `sendToParent({ type: "test_result", ... })`。2026/6/11 新增。

36. 🔥 **AI 判题挑战（judgeType: "ai"）禁止走自由运行模式，必须调 LLM API**。旧行为：testCases 为空 → `run_code` 而非 `run_test` → 运行后零评估。正确行为：自由运行完成 → `onCodeRun` 回调 → POST `/api/student/course/judge` → LLM 根据题目要求评审代码 → 返回 `{passed, score, feedback}`。2026/6/11 新增。

37. 🔥 **Docker 全栈部署端口映射必须避开本地 dev 端口**。本地开发环境已占用 3000(Next.js dev)、3306(MySQL 8.0)、8000(ChromaDB)。`docker-compose.yml` 映射到 3001/3307/8001 避免冲突。如需上线标准端口，停止本地服务后修改左边端口号。2026/6/11 新增。

38. 🔥 **Dockerfile runner 阶段必须重跑 `prisma generate`**。builder 生成的 `.prisma` 目录在所有 COPY 步骤后会被 `npm ci` 覆盖。解决方案：runner 阶段在 `npm ci` 和所有 COPY 之后执行 `RUN npx prisma generate`。2026/6/11 新增。

39. 🔥 **Dockerfile 必须包含 `src/` 和 `scripts/` 目录**。runner 阶段运行 `seed-rag.ts` → import `../src/server/rag/chunker` → 如果 `src/` 未复制进镜像会报 MODULE_NOT_FOUND。2026/6/11 新增。

## 当前进度 & 待做

### ✅ 已完成
- **阶段一**：项目骨架+登录+知识图谱+星火接入+数据库
- **阶段二**：对话(SSE)+资源生成(6子Agent)+Guardian校验
- **阶段三**：教师端真实数据(统计/列表/热力图/学生详情)
- **阶段四-预习闭环**：教学进度指针+知识图谱增强(锁定/推荐/静态内容)+教师分层资源生成(3层×6种=16份并行)→预览→发布+学生苏格拉底预习对话+Analyzer Agent(6维学情增量)+教师预习总览+预习详情(原始数据/AI分析/教师覆盖)
- **阶段四-项目闭环**：ProjectSession模型+个性化项目指导书(基于knowledgeScores)+三栏开发界面(知识卡片/代码编辑器/报告表单/代码助手)+代码标注+文件上传+4章节报告+AI初评(创新性/实用性/完整性/难度)+教师4维评分+AI综合评价反馈+学情更新
- **阶段四-可视化**：ECharts力导向图(知识图谱,替换硬编码SVG)+ECharts热力图(教师仪表盘)+ECharts雷达图(学生详情6维画像)
- **知识图谱静态内容**：18个JS知识点全量(diagram+explanation+codeExample,71KB)
- **Bridge Agent 推送**：教师推送补救练习包 + `repairJsonString` JSON 修复（2026/6/3）
- **ReportWriter Agent**：教师自定义学习报告生成（2026/6/3）
- **RAG 管线全量接入**：ChromaDB 向量库 + chunker/embedder/retriever/vector-store 四件套。`/api/agent/generate` 已接入 `retrieveRelevantContext()`，ChromaDB 不可用时静默降级。管理端点 `/api/admin/rag/reindex` 可全量/增量重建索引。🆕 2026/6/10 已实际部署运行（Docker + 191 条向量 + 轻量级嵌入）
- **Guardian 修正循环**：`enableGuardian` 默认 `true`，`maxRounds: 3`。`generateWithGuardian()` 完整 while 循环（guardian.ts:190-203），前端接收 `correction_round` / `guardian_check` SSE 事件（2026/6/3 核实）
- **"我已掌握"验证对话**：`VerifyDialog.tsx`（314行）完整实现，调用 `/api/student/knowledge/verify` SSE 端点（2026/6/3 核实）
- **ECharts 雷达图**：`EChartsRadar` 已在 `/student` 页面渲染（2026/6/3 核实）
- **架构深化（2026/6/4 上午）**：LLM Client 接缝（7个Agent可测试）、JSON 工具合并（消除136行重复代码）、数据访问层提取（消除26处内联Prisma查询）、SSE Hook 统一（消除7份reader循环）、删除 dead orchestrator.ts（203行）、Store 模式统一（消除重复apiGet）
- **多智能体运行时重构（2026/6/4 下午）🔥**：引入 Agent Runtime（BaseAgent / Blackboard / MessageBus / Orchestrator）+ 4 大协作智能体（GuardianAgent / GenOrchestratorAgent / LearningPipelineAgent / EvaluationPanelAgent）+ 15 子 Agent。旧 Agent 文件保留作为稳定实现，API 路由继续使用。协作 Agent 作为未来演进方向。LlmClient 接口新增 `chatStream()`。`/api/agent/generate` 从顺序 for 循环改为 `Promise.allSettled` 并行生成。
- **Quick Wins（2026/6/4）**：7 个 API 路由补全 `req.json()` 防护（400 替代 500）+ 2 个路由 `update`→`upsert` 修复 Prisma 存在性 bug + RAG 降级补全 `console.error` 日志。
- **全系统优化（2026/6/8）🔧**：16 项优化全面落地，零类型错误通过——
  - **健壮性**：LLM 超时保护(BaseAgent.think Promise.race 60s) + thinkWithRetry 指数退避重试 + Guardian fail-closed + EvaluationPanel 真正共识重评(分歧>30触发) + MessageBus 500条上限
  - **代码质量**：parseJsonFromReply 去重(消除5份私有实现,~50行) + spawnParallel Semaphore 并发控制(3并发) + 统一日志 logger.ts(替换44处裸console)
  - **API 防护**：generate 请求去重(10s/429) + submit 幂等保护(已提交→200缓存) + knowledge/content/graph Cache-Control 头
  - **用户体验**：useSSEStream 断线重连(3次指数退避) + 3 页骨架屏(student/teacher/knowledge-graph loading.tsx) + 修正循环定向修复(仅问题资源) + 暗色模式补全(Navbar/ContentPanel/ProjectWorkspace/ProjectReviewCard) + 移动端底部导航(三栏→单栏) + 键盘快捷键(Ctrl+S/Ctrl+Enter)
- **前端交互优化（2026/6/8）🎨**：9 项修复全面落地，零类型错误通过——
  - **数据真实性**：学习路径接入知识图谱 API（硬编码4节点→真实8节点+score驱动状态）+ 教师端表格显示真实姓名(userName字段)
  - **代码一致性**：ChatPanel + NodeDetailPanel 两处手写SSE reader → useSSEStream Hook 统一（消除另两套70+行reader循环）+ MarkdownContent组件替代散落各处的正则链
  - **交互完整性**：移动端底部导航真正切换三栏(unuseState) + 教师推送确认弹窗 + 学生端onboarding快捷提问 + 登出确认弹窗 + studentStore持久化(画像+评分刷新不丢)
  - **稳定性**：全局ErrorBoundary(layout.tsx) + Navbar登出确认 + 两处overview API补全userName字段
- **知识图谱滚动修复（2026/6/9）🔧**：ContentPanel 中 Radix ScrollArea 在 flex 布局中滚动失效——Root→Viewport→content 三层嵌套打断高度传递链。替换为原生 `<div className="overflow-y-auto">` + 父容器 `overflow-hidden` + 子元素 `min-h-0`。同步修复查看结果弹窗。
- **AI 主动破冰（2026/6/9）💬**：学生进入对话时 AI 主动发起第一条消息，不再空白等待——
  - **`/api/agent/chat`** 新增 `{ init: true }` 模式 → `handleInit()`。有画像时 Tutor 角色基于薄弱点/已掌握个性化开场；无画像时 Profiler 角色自我介绍+摸底提问。
  - **`ChatPanel`** 挂载时 `useEffect` + `useRef` 防重复 → 发送 init 请求，SSE 流式渲染 AI 问候。
  - **`PreviewChatPanel`** 切换到"AI 对话"Tab 时自动发送空 messages 请求 → 苏格拉底式 AI 主动介绍知识点+提出第一个引导问题。
- **ChromaDB + RAG 全量激活（2026/6/10）🚀**：向量数据库正式上线——
  - **Docker**：`chromadb/chroma:latest` 镜像拉取 + 容器启动（端口 8000，cosine 相似度）
  - **registry-mirrors**：Docker Hub 被墙 → 配 DaoCloud 镜像加速器
  - **轻量级嵌入**：`chromadb-default-embed` 安装失败（sharp 包 Windows 锁死 + ONNX 120MB 下载）→ 自研 `LightweightEmbeddingFunction`（中文 bigram + FNV-1a 哈希 + TF-IDF 压缩 + L2 归一化，384 维），注入 ChromaDB 客户端，彻底绕过 ONNX 依赖
  - **种子数据**：`scripts/seed-rag.ts` 成功灌入 191 条向量（18 节点 × 3 字段分块）
  - **命令**：`docker-compose up -d chroma` 启动 / `npx tsx scripts/seed-rag.ts` 重建索引

- **结构化课程（2026/6/10）📚**：学生前端重构 —— 从"学习数据看板"改造为真正的学习环境——
  - **路由**：`/student/course`（自动跳转进度） → `/student/course/[nodeId]`（课程播放器）
  - **三栏布局**：左侧 CourseTOC 目录(280px) + 中央讲义/编码/验证三区 + 右侧 CourseTutor AI助教(380px)
  - **三步关卡**：📖 阅读讲义（3 Tab 全部读过）→ ✏️ 编码挑战（27 题，80% 精确匹配判题 + 20% AI 判题）→ 🤖 AI 验证（苏格拉底式问答，通过后解锁下一节）
  - **CodeSandbox**：iframe + postMessage 安全执行 JS，捕获 console.log/error 输出，支持判题模式（精确输出匹配）
  - **CourseTutor**：tutor 模式（ChromaDB RAG 检索 + 课程上下文答疑）+ verify 模式（2-3 轮苏格拉底问答 → JSON 评分结果）
  - **3 条新 API**：`/api/student/course/chat`(SSE) / `progress`(GET/PUT) / `challenges`(GET)
  - **进度持久化**：`data/course-progress/{userId}.json` — 细粒度追踪三步完成状态 + 自动跳到下一节
  - **Dashboard 入口**：中栏新增渐变色"开始学习"横幅按钮
  - **零类型错误 + 零破坏性变更 + 27 道编码题覆盖 18 节点**

- **编码挑战判题修复（2026/6/11）⚖️**：两步判题全部真实化——
  - **精确判题**：沙箱 `run_test` 原来只 catch 发 `test_result`（失败路径），成功路径不发送 → 永远 0 通过。修复：每个测试用例独立 `fakeConsole` 捕获输出 + 最后一行 `JSON.stringify(input)` 与 `expectedOutput` 标准化比较 → 逐条发送 `test_result`。
  - **AI 判题**：原来 testCases 为空 → 走自由运行 → 零评估。修复：新增 `onCodeRun` prop → 自由运行完成后回调，调 `/api/student/course/judge`（🆕 POST 端点）→ LLM 评审代码 vs 挑战要求 → 返回 `{passed, score, feedback}` → 前端显示评分卡片。
  - **StepIndicator 交互**：从纯展示 `<div>` 改为 `<button>` + `onStepClick` → 已完成/进行中/已解锁步骤均可点击切换。
  - **挑战 API 参数修复**：`/api/student/course/challenges` 补上缺失的 `?nodeId=...` 参数。

- **Docker 全栈部署（2026/6/11）🐳**：项目完整容器化上线——
  - **docker-compose.yml**：三服务编排（app/db/chroma），MySQL 8.0 替代原 PostgreSQL 占位，端口映射 3001/3307/8001 避让本地 dev 环境
  - **Dockerfile**：多阶段构建（base→builder→runner），runner 阶段重跑 `prisma generate`，`npm ci` 安装全部依赖（含 tsx + prisma CLI），复制 `src/` + `scripts/` 目录
  - **docker-entrypoint.sh**：自动等待 MySQL 健康 → `prisma db push` 同步表 → 空库检测自动灌入种子 → 启动 `next start`
  - **.dockerignore**：排除 `.next`/`node_modules`/`.env`/`.git`/`uploads/`/`.claude/`
  - **验证结果**：三容器全部 healthy ✅ + 种子 2 用户 18 知识点 ✅ + RAG 191 条向量索引 ✅ + 登录页 200 ✅ + API 正常响应 ✅

### 📋 待做（按优先级）

**高优先级**：
- **文档+PPT+7分钟演示视频**（初赛截止 2026/6/30，还剩 20 天）⚠️ 最紧迫

**中优先级**：
- 教师对话式报告模板定制（当前 `ReportGenerator.tsx` 只支持固定按钮触发，ReportWriter 后端已支持 individual/class/comparison 三种类型，但缺少通过自然语言对话自定义模板格式/内容的交互）

**低优先级**：
- ECharts 知识图谱性能优化（大量节点时，当前 18 节点完全够用）
