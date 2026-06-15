"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { X, Sparkles, Loader2, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSSEStream } from "@/hooks/useSSEStream";

interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

interface VerifyDialogProps {
  nodeId: string;
  nodeName: string;
  onClose: () => void;
  onPassed?: (score: number) => void;
}

export function VerifyDialog({
  nodeId,
  nodeName,
  onClose,
  onPassed,
}: VerifyDialogProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [verdict, setVerdict] = useState<{
    passed: boolean;
    score: number;
    feedback: string;
  } | null>(null);
  const [started, setStarted] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { isStreaming, error, clearError, startStream } = useSSEStream();

  // 滚动到底部
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  // SSE 流式验证（共享 useSSEStream hook — 消除内联 reader 循环）
  const doVerifyStream = useCallback(
    async (msgList: Message[]) => {
      let fullText = "";
      const assistantIdx = msgList.length;

      await startStream(
        "/api/student/knowledge/verify",
        { nodeId, messages: msgList },
        (data) => {
          if (data.type === "token") {
            fullText += String(data.token || "");
            const currentText = fullText;
            setMessages((prev) => {
              const next = [...prev];
              if (next[assistantIdx]) {
                next[assistantIdx] = { role: "assistant", content: currentText };
              }
              return next;
            });
          } else if (data.type === "verdict") {
            setVerdict(data.verdict as { passed: boolean; score: number; feedback: string });
            if ((data.verdict as Record<string, unknown>)?.passed && onPassed) {
              onPassed((data.verdict as Record<string, unknown>).score as number);
            }
          }
        }
      );
    },
    [nodeId, onPassed, startStream]
  );

  // 自动开始验证
  const startVerification = useCallback(async () => {
    setStarted(true);

    const initMsg: Message = {
      role: "user",
      content: "我准备好验证了，请开始提问。",
    };
    const initMessages = [initMsg];
    setMessages([...initMessages, { role: "assistant", content: "" }]);

    await doVerifyStream(initMessages);
  }, [doVerifyStream]);

  // 发送用户回答
  const sendMessage = async () => {
    if (!input.trim() || isStreaming) return;

    const userMsg = input.trim();
    setInput("");

    const updatedMessages: Message[] = [
      ...messages,
      { role: "user", content: userMsg },
    ];
    setMessages([...updatedMessages, { role: "assistant", content: "" }]);

    await doVerifyStream(updatedMessages);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full mx-4 h-[500px] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <div>
            <h3 className="font-heading font-semibold">知识验证 — {nodeName}</h3>
            <p className="text-xs text-muted-foreground">
              AI 会提出 3-5 个问题检验掌握程度
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mx-5 mt-3 flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-6 text-xs text-red-600 hover:text-red-800"
              onClick={clearError}
            >
              关闭
            </Button>
          </div>
        )}

        {/* Messages */}
        <ScrollArea className="flex-1 px-5 py-3">
          <div className="space-y-3" ref={scrollRef}>
            {/* 初始状态：自动开始按钮 */}
            {!started && !verdict && (
              <div className="text-center py-12">
                <Sparkles className="w-8 h-8 text-indigo-400 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  准备验证 <strong>{nodeName}</strong> 的掌握情况
                </p>
                <Button
                  size="sm"
                  className="mt-3 gap-1.5"
                  onClick={startVerification}
                  disabled={isStreaming}
                >
                  {isStreaming ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  开始验证
                </Button>
              </div>
            )}

            {/* 消息列表：显示 user 和 assistant */}
            {messages.map((msg, i) =>
              msg.role === "assistant" ? (
                <div key={i} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  </div>
                  <div className="bg-muted rounded-lg px-3 py-2 text-sm flex-1 whitespace-pre-wrap">
                    {msg.content || (
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    )}
                  </div>
                </div>
              ) : msg.role === "user" ? (
                <div key={i} className="flex justify-end gap-3">
                  <div className="bg-indigo-500 text-white rounded-lg px-3 py-2 text-sm max-w-[75%] whitespace-pre-wrap">
                    {msg.content}
                  </div>
                  <div className="w-7 h-7 rounded-full bg-indigo-500 flex items-center justify-center flex-shrink-0">
                    <span className="text-white text-xs font-medium">我</span>
                  </div>
                </div>
              ) : null
            )}

            {/* Verdict */}
            {verdict && (
              <div
                className={cn(
                  "border rounded-xl p-4",
                  verdict.passed
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-red-50 border-red-200"
                )}
              >
                <div className="flex items-center gap-2 mb-2">
                  {verdict.passed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600" />
                  )}
                  <span
                    className={cn(
                      "font-medium text-sm",
                      verdict.passed ? "text-emerald-700" : "text-red-700"
                    )}
                  >
                    {verdict.passed ? "验证通过 ✅" : "验证未通过 ❌"}
                  </span>
                  <Badge
                    className={cn(
                      "text-xs ml-auto",
                      verdict.passed
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    )}
                  >
                    得分 {verdict.score}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {verdict.feedback}
                </p>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Input（验证中 + 未出结果时显示） */}
        {started && !verdict && (
          <div className="px-5 py-3 border-t flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="输入你的回答..."
              disabled={isStreaming}
              className="text-sm"
            />
            <Button
              size="sm"
              onClick={sendMessage}
              disabled={isStreaming || !input.trim()}
            >
              {isStreaming ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "发送"
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
