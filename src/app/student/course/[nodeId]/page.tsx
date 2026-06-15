"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useStudentStore } from "@/stores/studentStore";
import { CourseLecture } from "@/components/student/CourseLecture";
import { CourseTOC } from "@/components/student/CourseTOC";
import { CodeSandbox, ChallengeResult } from "@/components/student/CodeSandbox";
import { CourseTutor } from "@/components/student/CourseTutor";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Sparkles,
  Menu,
  X,
  Maximize2,
  Minimize2,
  Terminal,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ============================================================
// 类型
// ============================================================

interface Challenge {
  id: string;
  title: string;
  description: string;
  initialCode: string;
  testCases: Array<{ input: string; expectedOutput: string }>;
  judgeType: "exact" | "ai";
  hint?: string;
}

interface ChallengeSet {
  nodeId: string;
  challenges: Challenge[];
}

interface CourseProgress {
  read: boolean;
  challengesCompleted: number;
  totalChallenges: number;
  verified: boolean;
}

// ============================================================
// 步骤指示器
// ============================================================

const STEPS = [
  { key: "read", label: "阅读讲义", icon: "📖" },
  { key: "code", label: "编码挑战", icon: "✏️" },
  { key: "verify", label: "AI 验证", icon: "🤖" },
];

function StepIndicator({
  currentStep,
  progress,
  onStepClick,
}: {
  currentStep: "read" | "code" | "verify";
  progress: CourseProgress;
  onStepClick?: (step: "read" | "code" | "verify") => void;
}) {
  const stepOrder = ["read", "code", "verify"];
  const currentIdx = stepOrder.indexOf(currentStep);

  const getStepState = (key: string, idx: number) => {
    if (key === "read" && progress.read) return "done";
    if (key === "code" && progress.challengesCompleted >= progress.totalChallenges && progress.totalChallenges > 0)
      return "done";
    if (key === "verify" && progress.verified) return "done";
    if (idx === currentIdx) return "active";
    // 已完成的前置步骤可点击，当前步骤可点击
    if (key === "read") return "clickable";
    if (key === "code" && progress.read) return "clickable";
    if (key === "verify" && progress.read) return "clickable";
    return "waiting";
  };

  const isClickable = (state: string) =>
    state === "done" || state === "active" || state === "clickable";

  return (
    <div className="flex items-center gap-1 px-4 py-2 bg-muted/30 rounded-lg">
      {STEPS.map((step, idx) => {
        const state = getStepState(step.key, idx);
        const clickable = isClickable(state);
        return (
          <div key={step.key} className="flex items-center gap-1">
            <button
              onClick={() => clickable && onStepClick?.(step.key as "read" | "code" | "verify")}
              disabled={!clickable}
              className={cn(
                "flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                clickable && "cursor-pointer hover:opacity-80",
                !clickable && "cursor-not-allowed",
                state === "done"
                  ? "bg-emerald-100 text-emerald-700"
                  : state === "active"
                    ? "bg-indigo-100 text-indigo-700 ring-1 ring-indigo-300"
                    : state === "clickable"
                      ? "bg-white text-foreground hover:bg-muted"
                      : "bg-white text-muted-foreground/50"
              )}
            >
              <span>{step.icon}</span>
              <span className="hidden sm:inline">{step.label}</span>
              {state === "done" && (
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              )}
            </button>
            {idx < STEPS.length - 1 && (
              <div
                className={cn(
                  "w-4 h-0.5",
                  state === "done" ? "bg-emerald-300" : "bg-muted-foreground/20"
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// 主页面
// ============================================================

export default function CoursePage() {
  const params = useParams();
  const router = useRouter();
  const nodeId = params.nodeId as string;
  const profile = useStudentStore((s) => s.profile);
  const knowledgeScores = useStudentStore((s) => s.knowledgeScores);

  // 课程数据
  const [nodeName, setNodeName] = useState("");
  const [nodeLevel, setNodeLevel] = useState("beginner");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [currentChallengeIdx, setCurrentChallengeIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  // 进度状态
  const [progress, setProgress] = useState<CourseProgress>({
    read: false,
    challengesCompleted: 0,
    totalChallenges: 0,
    verified: false,
  });
  const [currentStep, setCurrentStep] = useState<"read" | "code" | "verify">("read");

  // UI 状态
  const [showTOC, setShowTOC] = useState(false);
  const [fullscreenCode, setFullscreenCode] = useState(false);
  const [judgeResults, setJudgeResults] = useState<ChallengeResult[]>([]);
  const [challengeAllPassed, setChallengeAllPassed] = useState(false);

  // AI 判题状态
  const [aiJudging, setAiJudging] = useState(false);
  const [aiJudgeResult, setAiJudgeResult] = useState<{
    passed: boolean;
    score: number;
    feedback: string;
  } | null>(null);

  // ============================================================
  // 加载课程数据
  // ============================================================

  useEffect(() => {
    if (!nodeId) return;
    setLoading(true);

    Promise.all([
      fetch(`/api/knowledge/content?nodeId=${encodeURIComponent(nodeId)}`).then(r => r.ok ? r.json() : null),
      fetch("/api/knowledge/graph").then(r => r.ok ? r.json() : null),
      fetch("/api/student/course/progress").then(r => r.ok ? r.json() : null),
      fetch(`/api/student/course/challenges?nodeId=${encodeURIComponent(nodeId)}`).then(r => r.ok ? r.json() : null),
    ])
      .then(([contentData, graphData, progressData, challengesData]) => {
        // 节点名称
        if (graphData?.nodes) {
          const node = graphData.nodes.find(
            (n: { id: string }) => n.id === nodeId
          );
          if (node) {
            setNodeName(node.name || nodeId);
            setNodeLevel(node.level || "beginner");
          }
        }

        // 课程进度
        if (progressData?.progress?.[nodeId]) {
          const p = progressData.progress[nodeId];
          setProgress({
            read: p.read || false,
            challengesCompleted: p.challengesCompleted || 0,
            totalChallenges: p.totalChallenges || 0,
            verified: p.verified || false,
          });

          // 确定当前步骤
          if (!p.read) setCurrentStep("read");
          else if (!p.verified && (p.challengesCompleted || 0) < (p.totalChallenges || 0))
            setCurrentStep("code");
          else if (p.read && p.challengesCompleted >= (p.totalChallenges || 0) && !p.verified)
            setCurrentStep("verify");
          else setCurrentStep("read");
        }

        // 编码挑战
        if (challengesData?.challenges) {
          setChallenges(challengesData.challenges);
          if (!progressData?.progress?.[nodeId]) {
            setProgress((prev) => ({
              ...prev,
              totalChallenges: challengesData.challenges.length,
            }));
          }
        }
      })
      .catch((err) => {
        console.error("加载课程数据失败:", err);
      })
      .finally(() => setLoading(false));
  }, [nodeId]);

  // ============================================================
  // 进度保存
  // ============================================================

  const saveProgress = useCallback(
    async (update: Partial<CourseProgress>) => {
      const next = { ...progress, ...update };
      setProgress(next);

      try {
        await fetch("/api/student/course/progress", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nodeId,
            progress: next,
          }),
        });
      } catch {
        // 静默失败，下次加载时恢复
      }
    },
    [nodeId, progress]
  );

  // ============================================================
  // 步骤切换
  // ============================================================

  const handleReadComplete = () => {
    saveProgress({ read: true });
    if (challenges.length > 0) {
      setCurrentStep("code");
    } else {
      // 无挑战题直接进入验证
      saveProgress({ challengesCompleted: 0, totalChallenges: 0 });
      setCurrentStep("verify");
    }
  };

  const currentChallenge = challenges[currentChallengeIdx];

  const handleJudge = (results: ChallengeResult[]) => {
    setJudgeResults(results);
    const allPassed = results.length > 0 && results.every((r) => r.passed);
    setChallengeAllPassed(allPassed);

    if (allPassed) {
      const completed = Math.min(
        currentChallengeIdx + 1,
        challenges.length
      );
      saveProgress({ challengesCompleted: completed });
    }
  };

  // AI 判题 — 自由运行完成后调用 LLM 评估
  const handleAIRun = useCallback(
    async (code: string, _outputs: unknown[], runError: string | null) => {
      if (!currentChallenge || currentChallenge.judgeType !== "ai") return;

      setAiJudging(true);
      setAiJudgeResult(null);

      try {
        const res = await fetch("/api/student/course/judge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            challenge: {
              id: currentChallenge.id,
              title: currentChallenge.title,
              description: currentChallenge.description,
              judgeType: "ai",
              hint: currentChallenge.hint,
            },
            nodeName,
          }),
        });

        if (!res.ok) throw new Error("AI judge API error");
        const result = await res.json();
        setAiJudgeResult(result);

        if (result.passed) {
          const completed = Math.min(
            currentChallengeIdx + 1,
            challenges.length
          );
          saveProgress({ challengesCompleted: completed });
          setChallengeAllPassed(true);
        }
      } catch (err) {
        console.error("AI 判题失败:", err);
        setAiJudgeResult({
          passed: false,
          score: 0,
          feedback: "AI 评判服务暂时不可用，请重试",
        });
      } finally {
        setAiJudging(false);
      }
    },
    [currentChallenge, nodeName, challenges.length, currentChallengeIdx, saveProgress]
  );

  const handleNextChallenge = () => {
    if (currentChallengeIdx < challenges.length - 1) {
      setCurrentChallengeIdx((prev) => prev + 1);
      setJudgeResults([]);
      setChallengeAllPassed(false);
      setAiJudgeResult(null);
      setAiJudging(false);
    }
  };

  const handleStepClick = (step: "read" | "code" | "verify") => {
    // 允许切换到已完成或在进行的步骤
    if (step === "read") {
      setCurrentStep("read");
    } else if (step === "code" && progress.read) {
      setCurrentStep("code");
    } else if (step === "verify" && progress.read) {
      setCurrentStep("verify");
    }
  };

  const handleGoToVerify = () => {
    saveProgress({
      challengesCompleted: challenges.length,
      totalChallenges: challenges.length,
    });
    setCurrentStep("verify");
  };

  const handleVerifyPassed = () => {
    saveProgress({ verified: true });

    // 更新 knowledgeScores
    const store = useStudentStore.getState();
    store.updateScores({ [nodeId]: 80 });

    // 自动跳到下一节
    fetch("/api/knowledge/graph")
      .then((r) => r.json())
      .then((data) => {
        const nodes = (data.nodes || []).sort(
          (a: { orderIndex?: number }, b: { orderIndex?: number }) =>
            (a.orderIndex || 0) - (b.orderIndex || 0)
        );
        const currentIdx = nodes.findIndex(
          (n: { id: string }) => n.id === nodeId
        );
        if (currentIdx >= 0 && currentIdx < nodes.length - 1) {
          setTimeout(() => {
            router.push(`/student/course/${nodes[currentIdx + 1].id}`);
          }, 1500);
        }
      })
      .catch(() => {});
  };

  // ============================================================
  // 导航
  // ============================================================

  const goToAdjacent = (direction: -1 | 1) => {
    fetch("/api/knowledge/graph")
      .then((r) => r.json())
      .then((data) => {
        const nodes = (data.nodes || []).sort(
          (a: { orderIndex?: number }, b: { orderIndex?: number }) =>
            (a.orderIndex || 0) - (b.orderIndex || 0)
        );
        const currentIdx = nodes.findIndex(
          (n: { id: string }) => n.id === nodeId
        );
        const targetIdx = currentIdx + direction;
        if (targetIdx >= 0 && targetIdx < nodes.length) {
          router.push(`/student/course/${nodes[targetIdx].id}`);
        }
      })
      .catch(() => {});
  };

  // ============================================================
  // 加载中
  // ============================================================

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-56px)]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // ============================================================
  // 渲染
  // ============================================================

  return (
    <div className="flex flex-col h-[calc(100vh-56px)]">
      {/* 顶部导航栏 */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-white/80 backdrop-blur-sm">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/student")}
          className="gap-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">工作台</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowTOC(!showTOC)}
          className="lg:hidden gap-1"
        >
          <Menu className="w-4 h-4" />
        </Button>

        <h1 className="font-heading font-semibold text-sm sm:text-base truncate flex-1">
          {nodeName || nodeId}
        </h1>

        {/* 步骤指示器 */}
        <StepIndicator currentStep={currentStep} progress={progress} onStepClick={handleStepClick} />

        <div className="w-px h-5 bg-border mx-1" />

        {/* 上下节导航 */}
        <Button variant="ghost" size="sm" onClick={() => goToAdjacent(-1)}>
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline text-xs">上一节</span>
        </Button>
        <Button variant="ghost" size="sm" onClick={() => goToAdjacent(1)}>
          <span className="hidden sm:inline text-xs">下一节</span>
          <ArrowRight className="w-4 h-4" />
        </Button>

        {/* 全屏代码 */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setFullscreenCode(!fullscreenCode)}
          className="hidden lg:flex"
        >
          {fullscreenCode ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </Button>
      </div>

      {/* 主内容区 */}
      <div className="flex flex-1 min-h-0">
        {/* 左侧目录 — 桌面端常显，移动端抽屉 */}
        <div
          className={cn(
            "lg:w-[280px] flex-shrink-0 border-r border-border bg-card",
            showTOC
              ? "fixed inset-0 z-50 lg:relative lg:inset-auto"
              : "hidden lg:block"
          )}
        >
          {showTOC && (
            <div className="lg:hidden absolute top-2 right-2 z-10">
              <Button variant="ghost" size="icon" onClick={() => setShowTOC(false)}>
                <X className="w-5 h-5" />
              </Button>
            </div>
          )}
          <CourseTOC
            currentNodeId={nodeId}
            onClose={() => setShowTOC(false)}
            className="h-full"
          />
        </div>

        {/* 中央 — 讲义 / 挑战 / 验证 */}
        <div
          className={cn(
            "flex-1 min-w-0 flex flex-col",
            fullscreenCode && "hidden lg:hidden"
          )}
        >
          {currentStep === "read" && (
            <CourseLecture
              nodeId={nodeId}
              nodeName={nodeName}
              level={nodeLevel}
              onReadComplete={handleReadComplete}
              className="flex-1"
            />
          )}

          {currentStep === "code" && currentChallenge ? (
            <div className="flex-1 flex flex-col p-4 overflow-y-auto min-h-0">
              {/* 挑战描述 */}
              <div className="mb-4 flex-shrink-0">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="text-xs">
                    挑战 {currentChallengeIdx + 1}/{challenges.length}
                  </Badge>
                  <Badge
                    className={cn(
                      "text-xs",
                      currentChallenge.judgeType === "exact"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-purple-100 text-purple-700"
                    )}
                  >
                    {currentChallenge.judgeType === "exact" ? "自动判题" : "AI 判题"}
                  </Badge>
                </div>
                <h3 className="font-heading font-semibold text-sm mb-1">
                  {currentChallenge.title}
                </h3>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                  {currentChallenge.description}
                </p>
                {currentChallenge.judgeType === "exact" && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {currentChallenge.testCases.map((tc, i) => (
                      <Badge
                        key={i}
                        variant="outline"
                        className="text-[10px] font-mono"
                      >
                        {tc.input} → {tc.expectedOutput}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* 代码沙箱 */}
              <div className="flex-1 min-h-0">
                <CodeSandbox
                  initialCode={currentChallenge.initialCode}
                  testCases={
                    currentChallenge.judgeType === "exact"
                      ? currentChallenge.testCases
                      : []
                  }
                  onJudge={handleJudge}
                  onCodeRun={
                    currentChallenge.judgeType === "ai"
                      ? handleAIRun
                      : undefined
                  }
                />
              </div>

              {/* AI 判题中 */}
              {aiJudging && (
                <div className="mt-3 p-3 bg-purple-50 border border-purple-200 rounded-lg">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-purple-500" />
                    <p className="text-xs text-purple-700">
                      🤖 AI 正在评判你的代码...
                    </p>
                  </div>
                </div>
              )}

              {/* AI 判题结果 */}
              {aiJudgeResult && !aiJudging && (
                <div
                  className={cn(
                    "mt-3 p-3 rounded-lg border",
                    aiJudgeResult.passed
                      ? "bg-emerald-50 border-emerald-200"
                      : "bg-red-50 border-red-200"
                  )}
                >
                  <div className="flex items-center gap-2 mb-1">
                    {aiJudgeResult.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-500" />
                    )}
                    <p
                      className={cn(
                        "text-xs font-medium",
                        aiJudgeResult.passed
                          ? "text-emerald-700"
                          : "text-red-700"
                      )}
                    >
                      AI 评分：{aiJudgeResult.score}/100
                      {" "}
                      {aiJudgeResult.passed ? "✅ 通过" : "❌ 未通过"}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                    {aiJudgeResult.feedback}
                  </p>
                  {!aiJudgeResult.passed && (
                    <p className="text-xs text-muted-foreground mt-1">
                      💡 修改代码后重新提交检验
                    </p>
                  )}
                </div>
              )}

              {/* 判题结果 + 操作按钮 */}
              {challengeAllPassed && (
                <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <p className="text-xs text-emerald-700">
                      🎉 挑战通过！
                      {currentChallenge.judgeType === "exact"
                        ? " 所有测试用例均通过。"
                        : " AI 评判通过。"}
                    </p>
                  </div>
                  <div className="flex gap-2 mt-2">
                    {currentChallengeIdx < challenges.length - 1 ? (
                      <Button size="sm" onClick={handleNextChallenge}>
                        下一挑战
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    ) : (
                      <Button size="sm" onClick={handleGoToVerify}>
                        <Sparkles className="w-3.5 h-3.5 mr-1" />
                        进入 AI 验证
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : currentStep === "code" && !currentChallenge ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Terminal className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-1">该知识点暂无编码挑战</p>
              <p className="text-xs text-muted-foreground mb-4">
                挑战题目正在准备中
              </p>
              <Button size="sm" onClick={handleGoToVerify}>
                <Sparkles className="w-3.5 h-3.5 mr-1" />
                跳过，进入 AI 验证
              </Button>
            </div>
          ) : null}

          {currentStep === "verify" && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center overflow-y-auto">
              <div className="max-w-md">
                <div className="w-20 h-20 rounded-full bg-indigo-100 flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-10 h-10 text-indigo-500" />
                </div>
                <h2 className="font-heading font-semibold text-lg mb-2">
                  掌握验证
                </h2>
                <p className="text-sm text-muted-foreground mb-2">
                  你已经完成了「{nodeName}」的讲义阅读
                  {challenges.length > 0 && "和编码挑战"}
                </p>
                <p className="text-xs text-muted-foreground mb-6">
                  现在 AI 将通过对话来验证你是否真正掌握了这个知识点。
                  回答 2-3 个问题，通过后即可解锁下一节。
                </p>

                {/* 内嵌验证对话 */}
                <div className="border border-border rounded-xl overflow-hidden h-[300px] mb-4">
                  <CourseTutor
                    nodeId={nodeId}
                    nodeName={nodeName}
                    mode="verify"
                    onPassed={handleVerifyPassed}
                  />
                </div>

                {progress.verified && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <p className="text-xs text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ✅ 已通过验证！正在跳转到下一节...
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 右侧 — AI 助教（非验证模式时显示） */}
        {currentStep !== "verify" && (
          <div
            className={cn(
              "w-[380px] flex-shrink-0 border-l border-border flex flex-col",
              "hidden xl:flex",
              fullscreenCode && "hidden"
            )}
          >
            <CourseTutor
              nodeId={nodeId}
              nodeName={nodeName}
              mode="tutor"
            />
          </div>
        )}
      </div>
    </div>
  );
}
