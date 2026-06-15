"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { useStudentStore } from "@/stores/studentStore";
import {
  Brain,
  Target,
  BookOpen,
  TrendingUp,
  Clock,
  Send,
  Loader2,
  Sparkles,
  Map,
  LayoutDashboard,
} from "lucide-react";
import { cn, getLevelLabel, getLevelColor } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { ProjectHistory } from "@/components/student/ProjectHistory";
import { EChartsRadar } from "@/components/knowledge/EChartsRadar";
import { useSSEStream } from "@/hooks/useSSEStream";

// ============================================================
// 子组件
// ============================================================

/** 画像卡片 */
function ProfileCard() {
  const profile = useStudentStore((s) => s.profile);
  const scores = useStudentStore((s) => s.knowledgeScores);

  if (!profile) {
    return (
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Brain className="w-5 h-5 text-indigo-500" />
            学习画像
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8">
          <p className="text-sm text-muted-foreground mb-4">
            尚未构建学习画像
          </p>
          <p className="text-xs text-muted-foreground">
            在右侧对话窗口中与 AI 助手聊聊，开始构建你的专属画像
          </p>
        </CardContent>
      </Card>
    );
  }

  const completedCount = Object.values(scores).filter(
    (s) => s !== null && s >= 60
  ).length;
  const totalCount = Object.keys(scores).length;
  const progressPct = Math.round((completedCount / totalCount) * 100);

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Brain className="w-5 h-5 text-indigo-500" />
          学习画像
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 层级标签 */}
        <div className="flex items-center gap-2">
          <Badge className={cn("text-xs", getLevelColor(profile.knowledgeLevel))}>
            {getLevelLabel(profile.knowledgeLevel)}
          </Badge>
          <span className="text-xs text-muted-foreground">
            日均 {profile.learningFrequency.avgDailyMinutes} 分钟
          </span>
        </div>

        {/* 学习进度条 */}
        <div>
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>学习进度</span>
            <span>{completedCount}/{totalCount} 知识点 · {progressPct}%</span>
          </div>
          <Progress value={progressPct} className="h-1.5" />
        </div>

        {/* 薄弱点 */}
        {profile.weakPoints.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-1.5">薄弱环节</p>
            <div className="flex flex-wrap gap-1">
              {profile.weakPoints.map((wp) => (
                <Badge
                  key={wp}
                  variant="destructive"
                  className="text-xs bg-red-100 text-red-700 hover:bg-red-100 border-0"
                >
                  {wp === "closure" ? "闭包" : wp === "promise" ? "Promise" : wp}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* 近期关注 */}
        {profile.recentInterests.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-1.5">近期关注</p>
            <div className="flex flex-wrap gap-1">
              {profile.recentInterests.map((ri) => (
                <Badge key={ri} variant="secondary" className="text-xs">
                  {ri}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* 资源偏好 */}
        <div>
          <p className="text-xs text-muted-foreground mb-1.5">资源偏好</p>
          <div className="space-y-1">
            {Object.entries(profile.resourcePreference)
              .sort(([, a], [, b]) => b - a)
              .map(([key, val]) => (
                <div key={key} className="flex items-center gap-2">
                  <span className="text-xs w-12 text-foreground">
                    {key === "document" ? "文档" : key === "video" ? "视频" : "实操"}
                  </span>
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-400 rounded-full transition-all"
                      style={{ width: `${val * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground w-8 text-right">
                    {Math.round(val * 100)}%
                  </span>
                </div>
              ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** 学习路径组件 — 基于 knowledgeScores + 知识图谱计算真实路径 */
function LearningPath() {
  const profile = useStudentStore((s) => s.profile);
  const scores = useStudentStore((s) => s.knowledgeScores);
  const [pathNodes, setPathNodes] = useState<Array<{ id: string; name: string; status: "done" | "current" | "next" }>>([]);

  useEffect(() => {
    // 从知识图谱 API 获取节点列表，基于实际 scores 计算状态
    fetch("/api/knowledge/graph")
      .then((r) => r.json())
      .then((data) => {
        const nodes: Array<{ id: string; name: string; orderIndex: number }> = data.nodes || [];
        // 按 orderIndex 排序取前 8 个节点
        const sorted = nodes
          .sort((a: any, b: any) => (a.orderIndex || 0) - (b.orderIndex || 0))
          .slice(0, 8);

        let foundCurrent = false;
        const path = sorted.map((n, idx) => {
          const score = scores[n.id];
          const isDone = score !== null && score !== undefined && score >= 60;
          let status: "done" | "current" | "next";

          if (isDone) {
            status = "done";
          } else if (!foundCurrent) {
            status = "current";
            foundCurrent = true;
          } else {
            status = "next";
          }

          // 前 4 个节点至少保证有一个 current
          if (idx < 4 && !foundCurrent && !isDone && idx === sorted.length - 1) {
            status = "current";
          }

          return { id: n.id, name: n.name, status };
        });

        setPathNodes(path);
      })
      .catch(() => {
        // Fallback: 使用 profile 中的已掌握列表
        const completed = profile?.progress?.completed || [];
        const fallback = completed.slice(0, 4).map((c, i) => ({
          id: c,
          name: c,
          status: "done" as const,
        }));
        setPathNodes(fallback);
      });
  }, [scores, profile]);

  if (!profile) return null;
  if (pathNodes.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Map className="w-5 h-5 text-indigo-500" />
            学习路径
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">完成初步对话后将自动生成路径</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Map className="w-5 h-5 text-indigo-500" />
          学习路径
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-0">
          {pathNodes.map((node, i) => (
            <div key={node.id} className="flex items-start gap-3">
              {/* 连接线 + 节点 */}
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    "w-3 h-3 rounded-full border-2 flex-shrink-0",
                    node.status === "done"
                      ? "bg-emerald-500 border-emerald-500"
                      : node.status === "current"
                      ? "bg-indigo-500 border-indigo-500 ring-2 ring-indigo-200"
                      : "bg-muted border-muted-foreground/30"
                  )}
                />
                {i < pathNodes.length - 1 && (
                  <div
                    className={cn(
                      "w-0.5 h-6",
                      node.status === "done"
                        ? "bg-emerald-300"
                        : "bg-muted-foreground/20"
                    )}
                  />
                )}
              </div>
              <div className="pb-5">
                <p
                  className={cn(
                    "text-sm font-medium",
                    node.status === "current" && "text-indigo-600"
                  )}
                >
                  {node.name}
                  {node.status === "current" && (
                    <span className="ml-2 text-xs text-indigo-400">当前</span>
                  )}
                  {node.status === "done" && (
                    <span className="ml-2 text-xs text-emerald-500">✓</span>
                  )}
                </p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** 能力雷达 + 知识图谱入口 */
function RadarCard() {
  const profile = useStudentStore((s) => s.profile);
  const router = useRouter();

  // 从 profile 中提取 6 维分数，无数据时默认 50
  const studentScores: Record<string, number | null> = {
    syntax: profile?.syntax ?? 50,
    thinking: profile?.thinking ?? 50,
    engineering: profile?.engineering ?? 50,
    breadth: profile?.breadth ?? 50,
    depth: profile?.depth ?? 50,
    attitude: profile?.attitude ?? 50,
  };

  return (
    <Card className="flex-1 flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <LayoutDashboard className="w-5 h-5 text-indigo-500" />
          能力雷达
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          {profile ? "6维学习能力画像" : "尚未构建画像，显示默认值"}
        </p>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col items-center justify-center">
        <div className="w-full max-w-[340px]">
          <EChartsRadar
            studentScores={studentScores}
            studentName="我的能力"
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => router.push("/student/knowledge-graph")}
        >
          <Target className="w-3.5 h-3.5 mr-1" />
          查看知识图谱
        </Button>
      </CardContent>
    </Card>
  );
}

/** 对话面板 — 使用 useSSEStream Hook（自动重连、统一错误处理） */
function ChatPanel() {
  const messages = useStudentStore((s) => s.chatMessages);
  const addChatMessage = useStudentStore((s) => s.addChatMessage);
  const updateChatMessage = useStudentStore((s) => s.updateChatMessage);
  const profile = useStudentStore((s) => s.profile);
  const knowledgeScores = useStudentStore((s) => s.knowledgeScores);
  const setProfile = useStudentStore((s) => s.setProfile);
  const updateScores = useStudentStore((s) => s.updateScores);
  const [input, setInput] = useState("");
  const { isStreaming, error: sseError, startStream } = useSSEStream();
  const hasInitRef = useRef(false);

  // 首次进入对话 → AI 主动打招呼
  useEffect(() => {
    if (hasInitRef.current || messages.length > 0 || isStreaming) return;
    hasInitRef.current = true;

    const aiMsgId = (Date.now() + 1).toString();
    addChatMessage({
      id: aiMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
    });

    let aiContent = "";

    startStream(
      "/api/agent/chat",
      {
        init: true,
        hasProfile: !!profile,
        scores: knowledgeScores,
        level: profile?.knowledgeLevel || "beginner",
      },
      (data) => {
        if (data.type === "token" && data.token) {
          aiContent += String(data.token);
          updateChatMessage(aiMsgId, aiContent);
        }
        if (data.type === "error") {
          aiContent += `\n\n❌ 出错了：${data.message}`;
          updateChatMessage(aiMsgId, aiContent);
        }
      },
      1,
    );

    // 流结束后确保最终内容更新
    const finalize = () => {
      if (aiContent) {
        updateChatMessage(aiMsgId, aiContent);
      } else {
        updateChatMessage(aiMsgId, "抱歉，请求未返回内容，请重试。");
      }
    };
    // 延迟检查确保流已结束
    setTimeout(finalize, 500);
  }, []);

  const handleSend = async () => {
    if (!input.trim() || isStreaming) return;

    const currentInput = input.trim();
    const userMsg = {
      id: Date.now().toString(),
      role: "user" as const,
      content: currentInput,
      timestamp: new Date().toISOString(),
    };
    addChatMessage(userMsg);
    setInput("");

    // 创建 AI 消息占位
    const aiMsgId = (Date.now() + 1).toString();
    addChatMessage({
      id: aiMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
    });

    let aiContent = "";

    // 收集消息历史
    const history = [...messages, userMsg].map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    await startStream(
      "/api/agent/chat",
      {
        messages: history,
        hasProfile: !!profile,
        scores: knowledgeScores,
        level: profile?.knowledgeLevel || "beginner",
      },
      (data) => {
        // token — 流式文字
        if (data.type === "token" && data.token) {
          aiContent += String(data.token);
          updateChatMessage(aiMsgId, aiContent);
        }
        // profile — 画像数据（LLM 学习了足够多后输出）
        if (data.type === "profile" && data.knowledgeLevel) {
          setProfile({
            knowledgeLevel: (data.knowledgeLevel as "beginner" | "intermediate" | "advanced") || "beginner",
            weakPoints: (data.weakPointsGuess as string[]) || [],
            progress: {
              completed: (data.knownTopics as string[]) || [],
              current: "",
              next: [],
            },
            learningFrequency: {
              avgDailyMinutes: (data.dailyMinutes as number) || 45,
              activeDaysPerWeek: 5,
              lastActiveAt: new Date().toISOString(),
            },
            resourcePreference: (data.resourcePreference as { document: number; video: number; practice: number })
              || { document: 0.7, video: 0.5, practice: 0.9 },
            recentInterests: (data.interests as string[]) || [],
          });
          if (data.knownTopics) {
            const scores: Record<string, number> = {};
            for (const topic of data.knownTopics as string[]) {
              scores[topic] = 80;
            }
            updateScores(scores);
          }
        }
        // error
        if (data.type === "error") {
          aiContent += `\n\n❌ 出错了：${data.message}`;
          updateChatMessage(aiMsgId, aiContent);
        }
      },
      2, // 最多重试 2 次
    );

    // SSE 流结束后确保最终内容更新
    if (aiContent) {
      updateChatMessage(aiMsgId, aiContent);
    } else {
      updateChatMessage(aiMsgId, sseError || "抱歉，请求未返回内容，请重试。");
    }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 border-b">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="w-5 h-5 text-indigo-500" />
          智能对话
        </CardTitle>
      </CardHeader>

      {/* 消息列表 */}
      <ScrollArea className="flex-1 p-4">
        <AnimatePresence>
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-8"
            >
              <Sparkles className="w-8 h-8 text-indigo-300 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-2">
                你好！我是你的学习顾问
              </p>
              <p className="text-xs text-muted-foreground mb-4">
                告诉我你想学什么，我会为你规划学习路径并生成专属资源
              </p>
              {/* 🆕 快捷入口 */}
              <div className="flex flex-wrap gap-2 justify-center">
                {["我想学习 JavaScript 闭包", "帮我分析我的薄弱点", "推荐一个学习路径", "生成作用域的练习题"].map((q, i) => (
                  <button
                    key={i}
                    className="px-3 py-1.5 text-xs rounded-full border border-border bg-muted/50 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 transition-colors text-muted-foreground"
                    onClick={() => {
                      setInput(q);
                      // 触发输入框获得焦点
                      const inputEl = document.querySelector<HTMLInputElement>('[placeholder="输入你的问题..."]');
                      inputEl?.focus();
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "mb-4 flex",
                  msg.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-xl px-4 py-2.5 text-sm",
                    msg.role === "user"
                      ? "bg-indigo-500 text-white"
                      : "bg-muted text-foreground border border-border"
                  )}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  {msg.agentName && (
                    <p className="text-xs text-muted-foreground mt-1">
                      — {msg.agentName}
                    </p>
                  )}
                </div>
              </motion.div>
            ))
          )}
        </AnimatePresence>

        {isStreaming && (
          <div className="flex justify-start mb-4">
            <div className="bg-muted rounded-xl px-4 py-2.5 border border-border">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}
      </ScrollArea>

      {/* 输入区 */}
      <div className="p-3 border-t">
        <div className="flex items-center gap-2">
          <Input
            placeholder="输入你的问题..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            className="flex-1"
            disabled={isStreaming}
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!input.trim() || isStreaming}
          >
            {isStreaming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>
      </div>
    </Card>
  );
}

// ============================================================
// 主页面
// ============================================================

function RightPanel() {
  const [tab, setTab] = useState<"chat" | "projects" | "resources">("chat");

  return (
    <div className="flex flex-col h-full">
      {/* Tab 导航 */}
      <div className="flex gap-1 bg-muted rounded-lg p-1 mb-3">
        <button
          onClick={() => setTab("chat")}
          className={cn(
            "flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors",
            tab === "chat"
              ? "bg-white text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          对话
        </button>
        <button
          onClick={() => setTab("projects")}
          className={cn(
            "flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors",
            tab === "projects"
              ? "bg-white text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          项目
        </button>
        <button
          onClick={() => setTab("resources")}
          className={cn(
            "flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors",
            tab === "resources"
              ? "bg-white text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          资源
        </button>
      </div>

      {/* Tab 内容 */}
      <div className="flex-1 overflow-hidden">
        {tab === "chat" && <ChatPanel />}
        {tab === "projects" && <ProjectHistory />}
        {tab === "resources" && (
          <ResourcesPanel />
        )}
      </div>
    </div>
  );
}

/** 资源面板（已有生成资源列表） */
function ResourcesPanel() {
  const resources = useStudentStore((s) => s.resources);
  const router = useRouter();

  if (resources.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <BookOpen className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">暂无生成资源</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => router.push("/student/knowledge-graph")}
          >
            <Map className="w-3.5 h-3.5 mr-1" />
            知识图谱
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="space-y-2 pr-2">
        {resources.map((r) => (
          <div key={r.id} className="p-3 border rounded-lg text-sm">
            <Badge variant="outline" className="text-[10px] mb-1">{r.resourceType}</Badge>
            <p className="text-xs text-muted-foreground line-clamp-3">
              {typeof r.content?.markdown === "string"
                ? r.content.markdown.slice(0, 200)
                : JSON.stringify(r.content).slice(0, 200)}
            </p>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}

export default function StudentPage() {
  const [mobilePanel, setMobilePanel] = useState<"left" | "center" | "right">("center");
  const router = useRouter();

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-56px)] gap-0">
      {/* 左栏：画像 + 路径 — 移动端按 Tab 显示 */}
      <aside className={cn(
        "lg:w-[320px] flex-shrink-0 border-r border-border p-4 space-y-4 overflow-y-auto",
        mobilePanel === "left" ? "block" : "hidden lg:block",
      )}>
        <ProfileCard />
        <LearningPath />
      </aside>

      {/* 中栏：能力雷达 + 开始学习 — 移动端全宽 */}
      <main className={cn(
        "flex-1 p-4 flex flex-col min-w-0 gap-4",
        mobilePanel === "center" ? "block" : "hidden lg:flex",
      )}>
        {/* 🆕 课程入口横幅 */}
        <Card className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white border-0 shadow-lg">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <h3 className="font-heading font-semibold text-sm sm:text-base">
                📚 结构化课程
              </h3>
              <p className="text-xs text-indigo-100 mt-0.5">
                18 节互动课程 · 读讲义 + 写代码 + AI 验证
              </p>
            </div>
            <Button
              onClick={() => router.push("/student/course")}
              className="bg-white text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 whitespace-nowrap text-xs sm:text-sm"
            >
              <BookOpen className="w-4 h-4 mr-1.5" />
              开始学习
            </Button>
          </CardContent>
        </Card>
        <RadarCard />
      </main>

      {/* 右栏：Tab 面板 — 移动端按 Tab 显示 */}
      <aside className={cn(
        "lg:w-[400px] flex-shrink-0 border-l border-border p-4",
        mobilePanel === "right" ? "block" : "hidden lg:block",
      )}>
        <RightPanel />
      </aside>

      {/* 🆕 移动端底部导航 — 真正切换面板 */}
      <nav className="lg:hidden flex border-t border-border bg-background">
        {([
          { key: "left", label: "画像", icon: "📊" },
          { key: "center", label: "能力", icon: "🎯" },
          { key: "right", label: "对话", icon: "💬" },
        ] as const).map((item) => (
          <button
            key={item.key}
            onClick={() => setMobilePanel(item.key)}
            className={cn(
              "flex-1 py-3 text-xs font-medium transition-colors",
              mobilePanel === item.key
                ? "text-indigo-600 border-t-2 border-indigo-600 -mt-px"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
