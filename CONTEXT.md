# JS Master — 多智能体个性化 JavaScript 学习系统

面向单班级/固定学员的 AI 驱动 JS 教学平台，覆盖课前预习、课中项目开发、课后评价的完整教学闭环。

## Language

### 核心领域术语

**知识点（KnowledgeNode）**:
JavaScript 知识图谱中的一个节点，代表一个可教学的 JS 概念单元（如"闭包"、"Promise"）。
共有 18 个节点，通过 prerequisites 边形成有向无环图。
_Avoid_: 课程单元、章节、Module

**教学进度（Teaching Progress）**:
教师设定的当前教学位置——一个 KnowledgeNode 的 ID。该节点之前为"已讲授"，之后为"未讲授（锁定）"。
存储在 `data/class-settings.json`，教师端可修改。
_Avoid_: 课程进度指针、教学锚点

**预习（Preview）**:
学生对教师即将讲授的知识点进行课前准备。包含两阶段：（1）资料学习 + AI 苏格拉底式引导对话；（2）完成预习题目 + 写知识总结。
预习产生 `PreviewSession`，结束后触发 Analyzer Agent 分析，增量更新 StudentProfile。

**预习会话（PreviewSession）**:
一次完整预习过程的容器。包含：对话记录、题目作答、学生总结、AI 分析结果、学情增量。
_Avoid_: 预习记录、学习会话

**项目（Project）**:
预习之后的实践环节。系统根据学生 knowledgeScores 动态生成个性化项目指导书，学生在三栏界面中完成代码开发，提交项目报告。
_Avoid_: 作业、Task、Assignment

**项目会话（ProjectSession）**:
一次完整项目开发过程的容器。包含：项目指导书、代码提交、标记"不懂"的代码行、AI 初评、教师评分、AI 综合评价反馈。
通过 `previewSessionId` 关联到同知识点的 PreviewSession。
_Avoid_: 开发任务、编程作业

**学生分层（Student Tier）**:
基于 StudentProfile 6 维画像总分将学生分为三档：
- **基础层（Basic）**: < 40 分 — 侧重基础回顾 + 简单练习
- **进阶层（Standard）**: 40-70 分 — 标准预习资料 + 中等难度
- **挑战层（Challenge）**: > 70 分 — 深度探究 + 开放项目
分层在教师生成资源时确定，每个层次生成对应难度的数字资产。
_Avoid_: 分班、分级、Group

### 资源与内容

**数字资产（Digital Assets）**:
教师预览生成的教学资源，包含 6 种类型：讲义（分层）、导图（共享）、题库（分层）、视频脚本（分层）、实操（分层）、拓展（分层）。
_Avoid_: 教学材料、课件

**静态内容（Static Content）**:
知识图谱上每个知识点的固定介绍资料，包含 Mermaid 图解、中文文字说明、JS 代码示例。对锁定的知识点，学生只能查看静态内容，不能触发 AI 对话或生成。
存储在 `data/knowledge-node-content.json`。
_Avoid_: 知识点资料、说明文档

**项目指导书（Project Guide）**:
大模型根据学生 knowledgeScores 动态生成的项目说明文档，结构与实验报告模板一致（实现思路、关键代码、运行结果、总结收获）。掌握度越高的学生，项目涉及的知识点范围越广、难度越大。
_Avoid_: 实验要求、项目说明

### Agent 相关

**Analyzer Agent**:
新增 Agent。输入 PreviewSession 的原始数据（对话 + 题目 + 总结），输出结构化分析结果：掌握度估计、强弱项、6 维 profileDelta、挣扎主题、建议回顾知识点、综合评语。
_Avoid_: 分析器、评估模块

**苏格拉底式引导（Socratic Guidance）**:
预习对话的交互风格。AI 不直接给出答案，而是用反问和提示引导学生自己得出结论。由 Tutor Agent 的 system prompt 变体实现。
_Avoid_: 启发式教学、引导式对话

**代码标注（Code Marking）**:
学生在项目开发中标记"看不懂"的代码行。标注数据同时用于：（1）在互动面板中请求 AI 解释；（2）作为 Analyzer Agent 的输入信号，标记为 struggling 的主题；（3）教师端查看学生理解薄弱点。
_Avoid_: 代码标记、不懂标记

### 评价与反馈

**AI 初评（AI Initial Review）**:
学生提交项目后，由 Evaluator Agent 在后台异步生成。包含 4 维评分（创新性、实用性、完整性、难度）+ 综合评语。教师可在初评基础上修改。
_Avoid_: 自动批改、机器评分

**教师评分（Teacher Review）**:
教师在 AI 初评基础上对 4 维手动调整后的最终评分。触发 AI 生成综合评价反馈。
_Avoid_: 人工打分、最终评分

**知识验证对话（Knowledge Verification）**:
学生主动在知识图谱上标记"我已掌握"一个知识点时，AI 提出 3-5 个快速问题验证。通过后才更新 knowledgeScores。
_Avoid_: 掌握度测试、自评验证

### 数据与状态

**知识图谱状态**:
每个节点对学生有三种展示状态：
- **锁定**（灰色）：教师进度之后，只能看静态内容
- **可学**（正常色 + 边框）：教师进度之前但未掌握
- **已掌握**（绿色对勾 + 实心）：系统认定已掌握
另外有**高亮推荐**（脉冲光晕）：前置已掌握 + 自身未掌握 + 最接近当前进度的 2-3 个节点。
_Avoid_: 节点颜色、学习状态

**学情增量（Profile Delta）**:
每次预习/项目完成后，Analyzer Agent 输出的对 StudentProfile 6 维的增量变更（如 `{语法基础: +2, 编程思维: -1}`）。系统累加到现有分数（钳位 0-100），而非全量替换。
_Avoid_: 能力变更、分数更新

**原始数据（Raw Data）**:
学生在预习/项目中产生的未加工数据：完整对话记录、逐题作答（题干/学生答案/正确答案）、总结原文、代码标注列表。教师端可查看但不可修改。
_Avoid_: 源数据、未处理数据
