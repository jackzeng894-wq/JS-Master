# JS Master

**第十五届"中国软件杯"大学生软件设计大赛 A 组参赛项目**

基于讯飞星火大模型 + 多智能体协同的个性化 JavaScript 学习系统，包含学生端与教师端双端 Web 应用。

> 🏆 出题企业：科大讯飞 ｜ 初赛截止：2026/6/30

## 技术栈

| 分类 | 技术 |
|------|------|
| 前端框架 | Next.js 14 + TypeScript + TailwindCSS |
| UI 组件 | shadcn/ui + Radix UI |
| 可视化 | ECharts 5（力导向图 / 雷达图 / 热力图） |
| 数据库 | MySQL 8.0 + Prisma ORM |
| 向量数据库 | ChromaDB（191 条知识向量，cosine 相似度） |
| AI 大模型 | 讯飞星火 Spark 3.5（WebSocket 协议） |
| Agent 运行时 | 自研 BaseAgent / Blackboard / MessageBus / Orchestrator |
| 嵌入模型 | 自研 LightweightEmbeddingFunction（384 维哈希投影，零 ONNX 依赖） |
| 部署 | Docker Compose 三服务编排 |

## 快速开始

### 环境要求

- Node.js 18+ 
- MySQL 8.0
- Docker Desktop（ChromaDB 向量库）
- 讯飞星火 API 凭证（`.env` 文件）

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填入星火 API 凭证
```

### 3. 启动 ChromaDB

```bash
docker-compose up -d chroma
```

### 4. 初始化数据库

```bash
npx prisma db push
npm run db:seed
```

### 5. 灌入 RAG 向量

```bash
npx tsx scripts/seed-rag.ts
```

### 6. 启动开发服务器

```powershell
# Windows PowerShell
Remove-Item -Recurse -Force .next
npm run dev
```

访问 http://localhost:3000

## Docker 全栈部署

```bash
docker compose up -d --build    # 首次构建并启动全部服务
docker compose exec app npx tsx scripts/seed-rag.ts  # 灌入 RAG 向量
```

端口映射：App `3001` | MySQL `3307` | ChromaDB `8001`

## 项目架构

```
多智能体系统（13 Agent）
├── 学生侧：Profiler / Planner / Tutor / Evaluator
├── 教师侧：CourseManager / ClassAnalyst / Bridge / ReportWriter
├── 共享层：GenOrchestrator + 6子Agent / Guardian 双通道校验
└── 运行时：BaseAgent / Blackboard / MessageBus / Orchestrator
```

## 功能模块

- 📚 知识图谱（18 节点，力导向图可视化）
- 💬 AI 对话（SSE 流式，AI 主动破冰）
- 📖 结构化课程（讲义 → 编码挑战 → AI 验证）
- 🔍 RAG 知识检索（ChromaDB 语义搜索）
- ✏️ 项目开发（在线编辑器 + 代码助手 + AI 评审）
- 📊 教师仪表盘（热力图 + 预习管理 + 项目评价）
- 📝 学习报告（Bridge 推送 + ReportWriter 生成）

## 项目文档

详见 `docs/` 目录：需求分析说明书、系统设计说明书、数据库设计说明书、开发计划、前端设计方案。

## 团队协作

```bash
# 克隆仓库
git clone <repo-url>
cd RJB2

# 安装依赖
npm install

# 启动开发（每次启动前清缓存！）
Remove-Item -Recurse -Force .next
npm run dev
```
