"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Loader2,
  Send,
  FileText,
  Brain,
  PenLine,
  Play,
  Code,
  BookOpen,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ResourceItem {
  id: string;
  resourceType: string;
  content: Record<string, unknown>;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const RESOURCE_ICONS: Record<string, React.ReactNode> = {
  lecture: <FileText className="w-3.5 h-3.5" />,
  mindmap: <Brain className="w-3.5 h-3.5" />,
  quiz: <PenLine className="w-3.5 h-3.5" />,
  "video-script": <Play className="w-3.5 h-3.5" />,
  practice: <Code className="w-3.5 h-3.5" />,
  extended: <BookOpen className="w-3.5 h-3.5" />,
};

const RESOURCE_LABELS: Record<string, string> = {
  lecture: "讲解文档",
  mindmap: "思维导图",
  quiz: "练习题",
  "video-script": "视频课件",
  practice: "实操案例",
  extended: "拓展阅读",
};

interface PreviewChatPanelProps {
  sessionId: string;
  nodeId: string;
  nodeName: string;
  resources: ResourceItem[];
  onComplete: (data: {
    chatMessages: ChatMessage[];
    quizAnswers: Array<{ questionIndex: number; answer: string; correct: boolean }>;
    summary: string;
  }) => void;
}

export function PreviewChatPanel({
  sessionId,
  nodeId,
  nodeName,
  resources,
  onComplete,
}: PreviewChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedResource, setSelectedResource] = useState<ResourceItem | null>(null);
  const [phase, setPhase] = useState<"materials" | "chat" | "submit">("materials");
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [summary, setSummary] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const hasInitRef = useRef(false);

  // 首次进入 AI 对话 → AI 主动发起苏格拉底式引导
  useEffect(() => {
    if (hasInitRef.current || phase !== "chat" || messages.length > 0 || isLoading) return;
    hasInitRef.current = true;
    triggerGreeting();
  }, [phase, messages.length, isLoading]);

  const triggerGreeting = useCallback(async () => {
    setIsLoading(true);

    setMessages([{ role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/student/preview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, messages: [] }),
      });

      if (!res.ok || !res.body) throw new Error("请求失败");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "token") {
              fullText += data.token;
              setMessages([{ role: "assistant", content: fullText }]);
            }
          } catch { /* skip */ }
        }
      }
    } catch (e) {
      console.error("初始化问候失败:", e);
      setMessages([]);
    } finally {
      setIsLoading(false);
    }
  }, [nodeId]);

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg = input.trim();
    setInput("");
    const updatedMessages = [
      ...messages,
      { role: "user" as const, content: userMsg },
    ];
    setMessages(updatedMessages);
    setIsLoading(true);

    const assistantIdx = updatedMessages.length;
    setMessages([...updatedMessages, { role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/student/preview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, messages: updatedMessages }),
      });

      if (!res.ok || !res.body) throw new Error("请求失败");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "token") {
              fullText += data.token;
              setMessages((prev) => {
                const next = [...prev];
                next[assistantIdx] = { role: "assistant", content: fullText };
                return next;
              });
            }
          } catch { /* skip */ }
        }
      }
    } catch (e) {
      console.error("聊天错误:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = () => {
    onComplete({
      chatMessages: messages,
      quizAnswers: Object.entries(quizAnswers).map(([idx, ans]) => ({
        questionIndex: parseInt(idx),
        answer: ans,
        correct: true, // 由服务端判定
      })),
      summary,
    });
    setIsSubmitted(true);
  };

  if (isSubmitted) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
          <h3 className="font-heading font-semibold text-lg mb-1">预习提交成功</h3>
          <p className="text-sm text-muted-foreground">
            AI 正在分析你的学习数据...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full gap-0">
      {/* 左侧：资源面板 */}
      <div className="w-[280px] flex-shrink-0 border-r bg-muted/30 flex flex-col">
        <div className="px-4 py-3 border-b">
          <h4 className="font-medium text-sm">预习资料</h4>
          <p className="text-xs text-muted-foreground">{nodeName}</p>
        </div>
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-1.5">
            {resources.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedResource(r)}
                className={cn(
                  "w-full flex items-center gap-2 text-xs py-2 px-3 rounded-lg transition-colors text-left",
                  selectedResource?.id === r.id
                    ? "bg-indigo-50 text-indigo-700"
                    : "hover:bg-muted"
                )}
              >
                {RESOURCE_ICONS[r.resourceType] || <FileText className="w-3.5 h-3.5" />}
                {RESOURCE_LABELS[r.resourceType] || r.resourceType}
              </button>
            ))}
          </div>
        </ScrollArea>
        <div className="p-3 border-t">
          <Button
            size="sm"
            className="w-full"
            onClick={() => setPhase("submit")}
          >
            提交预习结果
          </Button>
        </div>
      </div>

      {/* 中间：内容/聊天 */}
      <div className="flex-1 flex flex-col min-w-0">
        {phase === "materials" || phase === "chat" ? (
          <>
            {/* 标签切换 */}
            <div className="flex border-b px-2">
              <button
                onClick={() => setPhase("materials")}
                className={cn(
                  "px-4 py-2 text-xs font-medium border-b-2 transition-colors",
                  phase === "materials"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-muted-foreground"
                )}
              >
                学习资料
              </button>
              <button
                onClick={() => setPhase("chat")}
                className={cn(
                  "px-4 py-2 text-xs font-medium border-b-2 transition-colors",
                  phase === "chat"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-muted-foreground"
                )}
              >
                AI 对话
              </button>
            </div>

            {phase === "materials" && (
              <ScrollArea className="flex-1 p-5">
                {selectedResource ? (
                  <div className="prose prose-sm max-w-none">
                    {selectedResource.content.markdown ? (
                      <div
                        className="whitespace-pre-wrap text-sm leading-relaxed"
                        dangerouslySetInnerHTML={{
                          __html: (selectedResource.content.markdown as string)
                            .replace(/^### (.+)$/gm, '<h3 class="text-base font-bold mt-4 mb-2">$1</h3>')
                            .replace(/^## (.+)$/gm, '<h2 class="text-lg font-bold mt-5 mb-3">$1</h2>')
                            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
                            .replace(/`([^`]+)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-xs text-indigo-600">$1</code>')
                            .replace(/```javascript\n?([\s\S]*?)```/g, '<pre class="bg-slate-900 text-slate-100 p-4 rounded-lg overflow-x-auto my-3 text-xs"><code>$1</code></pre>')
                            .replace(/\n\n/g, "<br/><br/>"),
                        }}
                      />
                    ) : selectedResource.content.tree ? (
                      <div>
                        <p className="font-semibold mb-4">{selectedResource.content.root as string}</p>
                        {Object.entries(
                          selectedResource.content.tree as Record<string, string[]>
                        ).map(([key, items]) => (
                          <div key={key} className="mb-3">
                            <p className="text-sm font-medium text-indigo-600 mb-1">{key}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {items.map((item, i) => (
                                <span key={i} className="px-2 py-1 bg-muted rounded-lg text-xs">
                                  {item}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <pre className="text-xs whitespace-pre-wrap text-muted-foreground">
                        {JSON.stringify(selectedResource.content, null, 2)}
                      </pre>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                    请从左侧选择资料开始学习
                  </div>
                )}
              </ScrollArea>
            )}

            {phase === "chat" && (
              <>
                <ScrollArea className="flex-1 px-5 py-3" ref={scrollRef}>
                  {messages.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-sm text-muted-foreground mb-3">
                        向 AI 提问关于 <strong>{nodeName}</strong> 的问题
                      </p>
                      <div className="flex flex-wrap gap-1.5 justify-center">
                        {[
                          "这个概念的核心是什么？",
                          "能举个实际例子吗？",
                          "常见的误区有哪些？",
                        ].map((q) => (
                          <button
                            key={q}
                            onClick={() => {
                              setInput(q);
                            }}
                            className="px-3 py-1.5 bg-muted rounded-full text-xs hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {messages.map((msg, i) => (
                        <div
                          key={i}
                          className={cn(
                            "flex gap-2 max-w-[85%]",
                            msg.role === "user" ? "ml-auto" : ""
                          )}
                        >
                          <div
                            className={cn(
                              "rounded-lg px-3 py-2 text-sm",
                              msg.role === "user"
                                ? "bg-indigo-600 text-white"
                                : "bg-muted"
                            )}
                          >
                            {msg.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>

                {/* 输入框 */}
                <div className="px-4 py-3 border-t flex gap-2">
                  <Input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                    placeholder="输入你的问题..."
                    disabled={isLoading}
                    className="text-sm"
                  />
                  <Button
                    size="sm"
                    onClick={sendMessage}
                    disabled={isLoading || !input.trim()}
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </>
            )}
          </>
        ) : null}

        {/* 提交阶段 */}
        {phase === "submit" && (
          <ScrollArea className="flex-1 p-5">
            <div className="space-y-5 max-w-md mx-auto">
              <h3 className="font-heading font-semibold text-lg">提交预习</h3>

              {/* 题目作答（简化：让学生自查） */}
              <div>
                <p className="text-sm font-medium mb-3">预习题目作答</p>
                {resources
                  .filter((r) => r.resourceType === "quiz")
                  .flatMap((r) => {
                    const content = r.content as Record<string, unknown>;
                    const questions = (content.questions as Array<Record<string, unknown>>) || [];
                    return questions.map((q, i) => ({ q, i, rid: r.id }));
                  })
                  .slice(0, 5)
                  .map((item) => (
                    <div key={`${item.rid}-${item.i}`} className="mb-3 p-3 border rounded-lg">
                      <p className="text-xs font-medium mb-2">
                        {item.i + 1}. {String(item.q.stem || "")}
                      </p>
                      <Input
                        value={quizAnswers[item.i] || ""}
                        onChange={(e) =>
                          setQuizAnswers((prev) => ({
                            ...prev,
                            [item.i]: e.target.value,
                          }))
                        }
                        placeholder="输入你的答案..."
                        className="text-sm"
                      />
                    </div>
                  ))}
              </div>

              {/* 总结 */}
              <div>
                <p className="text-sm font-medium mb-2">
                  用你自己的话总结本知识点（≥50字）
                </p>
                <textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="我学习了...，核心概念是...，我理解了..."
                  rows={5}
                  className="w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.length}/50 字
                </p>
              </div>

              <Button
                className="w-full gap-1.5"
                onClick={handleSubmit}
                disabled={summary.length < 50}
              >
                <CheckCircle2 className="w-4 h-4" />
                确认提交
              </Button>
            </div>
          </ScrollArea>
        )}
      </div>
    </div>
  );
}
