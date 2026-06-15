"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useSSEStream } from "@/hooks/useSSEStream";
import { useStudentStore } from "@/stores/studentStore";
import {
  Sparkles,
  Send,
  Loader2,
  MessageCircle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ============================================================
// 类型
// ============================================================

interface TutorMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
}

interface CourseTutorProps {
  nodeId: string;
  nodeName: string;
  /** "tutor" — 侧边栏答疑助教；"verify" — 掌握验证对话 */
  mode: "tutor" | "verify";
  /** 验证通过回调 */
  onPassed?: () => void;
  className?: string;
}

// ============================================================
// 组件
// ============================================================

export function CourseTutor({
  nodeId,
  nodeName,
  mode,
  onPassed,
  className,
}: CourseTutorProps) {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState("");
  const [verified, setVerified] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    passed: boolean;
    score: number;
    feedback: string;
  } | null>(null);

  const { isStreaming, startStream } = useSSEStream();
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasInitRef = useRef(false);
  const knowledgeScores = useStudentStore((s) => s.knowledgeScores);

  // 自动滚动
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // 验证模式：主动发起第一个问题
  useEffect(() => {
    if (mode !== "verify" || hasInitRef.current) return;
    hasInitRef.current = true;

    const aiMsgId = Date.now().toString();
    setMessages([{ id: aiMsgId, role: "assistant", content: "" }]);

    let aiContent = "";

    startStream(
      "/api/student/course/chat",
      {
        nodeId,
        nodeName,
        mode: "verify",
        scores: knowledgeScores,
        history: [],
      },
      (data) => {
        if (data.type === "token" && data.token) {
          aiContent += String(data.token);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId ? { ...m, content: aiContent } : m
            )
          );
        }
        if (data.type === "verify_result") {
          const result = {
            passed: (data.passed as boolean) ?? false,
            score: (data.score as number) ?? 0,
            feedback: (data.feedback as string) ?? "",
          };
          setVerifyResult(result);
          if (result.passed) {
            setVerified(true);
            onPassed?.();
          }
        }
        if (data.type === "error") {
          aiContent += `\n\n❌ 出错了：${data.message}`;
        }
      },
      1,
    );
  }, [mode, nodeId, nodeName]);

  const handleSend = async () => {
    if (!input.trim() || isStreaming) return;

    const currentInput = input.trim();
    const userMsg: TutorMessage = {
      id: Date.now().toString(),
      role: "user",
      content: currentInput,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    const aiMsgId = (Date.now() + 1).toString();
    setMessages((prev) => [
      ...prev,
      { id: aiMsgId, role: "assistant", content: "" },
    ]);

    let aiContent = "";

    const history = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    await startStream(
      "/api/student/course/chat",
      {
        nodeId,
        nodeName,
        mode,
        scores: knowledgeScores,
        history,
      },
      (data) => {
        if (data.type === "token" && data.token) {
          aiContent += String(data.token);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId ? { ...m, content: aiContent } : m
            )
          );
        }
        if (data.type === "verify_result") {
          const result = {
            passed: (data.passed as boolean) ?? false,
            score: (data.score as number) ?? 0,
            feedback: (data.feedback as string) ?? "",
          };
          setVerifyResult(result);
          if (result.passed) {
            setVerified(true);
            onPassed?.();
          }
        }
        if (data.type === "error") {
          aiContent += `\n\n❌ 出错了：${data.message}`;
        }
      },
      1,
    );
  };

  const isVerifyMode = mode === "verify";

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* 头部 */}
      <div className="px-4 py-3 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          <h3 className="font-heading font-semibold text-sm">
            {isVerifyMode ? "掌握验证" : "AI 助教"}
          </h3>
          <Badge variant="outline" className="text-[10px]">
            {nodeName}
          </Badge>
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          {isVerifyMode
            ? "回答 AI 的问题，证明你已经掌握了这个知识点"
            : "针对当前知识点的专属答疑助教"}
        </p>
      </div>

      {/* 消息列表 */}
      <ScrollArea className="flex-1" ref={scrollRef as any}>
        <div className="p-4 space-y-3">
          {messages.length === 0 && !isVerifyMode && (
            <div className="text-center py-8">
              <MessageCircle className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">
                有任何关于「{nodeName}」的问题都可以问我
              </p>
              <div className="flex flex-wrap gap-1.5 justify-center mt-3">
                {["这里不太懂，能再解释一下吗？", "给我一个实际应用的例子", "这个概念和前一个知识点有什么关联？"].map(
                  (q, i) => (
                    <button
                      key={i}
                      className="px-2.5 py-1 text-[10px] rounded-full border border-border bg-muted/50 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 transition-colors text-muted-foreground"
                      onClick={() => {
                        setInput(q);
                      }}
                    >
                      {q}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex",
                msg.role === "user" ? "justify-end" : "justify-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[85%] rounded-xl px-3 py-2 text-xs",
                  msg.role === "user"
                    ? "bg-indigo-500 text-white"
                    : "bg-muted text-foreground border border-border"
                )}
              >
                {msg.content ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <div className="flex items-center gap-1 py-1">
                    <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce" />
                    <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce delay-75" />
                    <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce delay-150" />
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* 验证结果 */}
          {verifyResult && (
            <div
              className={cn(
                "p-3 rounded-xl border",
                verifyResult.passed
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-red-50 border-red-200"
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                {verifyResult.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-500" />
                )}
                <p
                  className={cn(
                    "text-xs font-medium",
                    verifyResult.passed
                      ? "text-emerald-700"
                      : "text-red-700"
                  )}
                >
                  {verifyResult.passed
                    ? `✅ 验证通过！得分：${verifyResult.score}/100`
                    : `❌ 还需努力 · 得分：${verifyResult.score}/100`}
                </p>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {verifyResult.feedback}
              </p>
            </div>
          )}

          {/* 已验证 */}
          {verified && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
              <p className="text-xs text-emerald-700">
                恭喜！你已掌握「{nodeName}」
              </p>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* 输入区（验证通过后隐藏） */}
      {!verified && (
        <div className="p-3 border-t border-border flex-shrink-0">
          <div className="flex items-center gap-2">
            <Input
              placeholder={
                isVerifyMode
                  ? "输入你的回答..."
                  : `问关于${nodeName}的问题...`
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              className="flex-1 h-9 text-xs"
              disabled={isStreaming}
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!input.trim() || isStreaming}
              className="h-9 w-9"
            >
              {isStreaming ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
