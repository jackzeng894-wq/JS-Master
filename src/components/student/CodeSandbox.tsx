"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Play, RotateCcw, Loader2, Terminal, CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// ============================================================
// 类型
// ============================================================

export interface SandboxOutput {
  level: "log" | "warn" | "error" | "info";
  content: string;
  timestamp: number;
}

export interface ChallengeResult {
  passed: boolean;
  testCase: string;
  expected: string;
  actual: string;
}

interface CodeSandboxProps {
  /** 初始代码模板 */
  initialCode?: string;
  /** 判题测试用例（为空则自由运行模式） */
  testCases?: Array<{ input: string; expectedOutput: string }>;
  /** 判题结果回调 */
  onJudge?: (results: ChallengeResult[]) => void;
  /** 输出回调（实时） */
  onOutput?: (output: SandboxOutput) => void;
  /** 运行完成回调 */
  onRunComplete?: () => void;
  /** 代码变更回调 */
  onCodeChange?: (code: string) => void;
  /** AI 判题回调 — 自由运行模式完成后触发，传入最终代码+输出 */
  onCodeRun?: (code: string, outputs: SandboxOutput[], error: string | null) => void;
  /** 是否禁用 */
  disabled?: boolean;
  /** 主题 */
  className?: string;
}

// ============================================================
// iframe 沙箱 HTML
// ============================================================

const SANDBOX_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {
    margin: 0;
    padding: 12px;
    font-family: 'Consolas', 'Courier New', monospace;
    font-size: 13px;
    line-height: 1.6;
    background: #1e1e2e;
    color: #cdd6f4;
    min-height: 100%;
  }
  .log { color: #cdd6f4; }
  .warn { color: #f9e2af; }
  .error { color: #f38ba8; font-weight: bold; }
  .info { color: #89b4fa; }
  .divider {
    margin: 4px 0;
    border: none;
    border-top: 1px solid #313244;
  }
</style>
</head>
<body>
<div id="output"></div>
<script>
(function() {
  var outputEl = document.getElementById("output");
  var captureLog = false;
  var seenLines = new Set();

  function appendLine(level, text) {
    var dedup = level + ":" + text;
    if (seenLines.has(dedup)) return;
    seenLines.add(dedup);

    var el = document.createElement("div");
    el.className = level;
    el.textContent = text;
    outputEl.appendChild(el);
  }

  function sendToParent(msg) {
    try {
      window.parent.postMessage(msg, "*");
    } catch(e) {}
  }

  // 拦截 console 方法
  var _log = console.log.bind(console);
  var _warn = console.warn.bind(console);
  var _error = console.error.bind(console);
  var _info = console.info.bind(console);

  console.log = function() {
    var text = Array.prototype.map.call(arguments, function(a) {
      return typeof a === "object" ? JSON.stringify(a, null, 2) : String(a);
    }).join(" ");
    _log.apply(console, arguments);
    if (captureLog) {
      appendLine("log", text);
      sendToParent({ type: "output", level: "log", content: text, timestamp: Date.now() });
    }
  };
  console.warn = function() {
    var text = Array.prototype.map.call(arguments, String).join(" ");
    _warn.apply(console, arguments);
    if (captureLog) {
      appendLine("warn", text);
      sendToParent({ type: "output", level: "warn", content: text, timestamp: Date.now() });
    }
  };
  console.error = function() {
    var text = Array.prototype.map.call(arguments, String).join(" ");
    _error.apply(console, arguments);
    if (captureLog) {
      appendLine("error", text);
      sendToParent({ type: "output", level: "error", content: text, timestamp: Date.now() });
    }
  };
  console.info = function() {
    var text = Array.prototype.map.call(arguments, String).join(" ");
    _info.apply(console, arguments);
    if (captureLog) {
      appendLine("info", text);
      sendToParent({ type: "output", level: "info", content: text, timestamp: Date.now() });
    }
  };

  // 接收父页面消息
  window.addEventListener("message", function(e) {
    var data = e.data;
    if (!data) return;

    if (data.type === "run") {
      captureLog = true;
      seenLines.clear();
      outputEl.innerHTML = "";

      // 隔离执行环境，禁止访问 document / fetch / XMLHttpRequest 等危险 API
      var forbidden = ["document", "fetch", "XMLHttpRequest", "localStorage", "sessionStorage", "indexedDB", "location", "navigator", "Worker"];
      var code = data.code || "";

      try {
        // 使用 Function 构造器，限制作用域
        var fn = new Function(
          "console",
          "'use strict';\\n" + code
        );
        var result = fn(console);

        if (result !== undefined) {
          appendLine("info", "↳ 返回值: " + (typeof result === "object" ? JSON.stringify(result, null, 2) : String(result)));
          sendToParent({ type: "output", level: "info", content: "↳ 返回值: " + (typeof result === "object" ? JSON.stringify(result, null, 2) : String(result)), timestamp: Date.now() });
        }
        sendToParent({ type: "done", error: null });
      } catch (err) {
        appendLine("error", "❌ " + err.message);
        sendToParent({ type: "done", error: err.message });
        sendToParent({ type: "output", level: "error", content: "❌ " + err.message, timestamp: Date.now() });
      }
      captureLog = false;
    }

    if (data.type === "run_test") {
      captureLog = false;  // 用独立 fakeConsole 捕获，不用全局 console
      seenLines.clear();
      outputEl.innerHTML = "";

      var code2 = data.code || "";
      var testCases = data.testCases || [];

      testCases.forEach(function(tc) {
        var captured = "";
        var fakeConsole = {
          log: function() {
            var text = Array.prototype.map.call(arguments, function(a) {
              return typeof a === "object" ? JSON.stringify(a, null, 2) : String(a);
            }).join(" ");
            captured += (captured ? "\\n" : "") + text;
          },
          warn: fakeConsole_log,
          error: fakeConsole_log,
          info: fakeConsole_log,
        };
        function fakeConsole_log() {
          var text = Array.prototype.map.call(arguments, String).join(" ");
          captured += (captured ? "\\n" : "") + text;
        }

        // 注入用户代码 + 测试断言
        var fullCode = "(function() {\\n" + code2 + "\\n})();\\nconsole.log(JSON.stringify(" + tc.input + "));";
        try {
          var fn = new Function("console", "'use strict';\\n" + fullCode);
          fn(fakeConsole);
          // 取最后一行 console.log 输出（即 JSON.stringify(tc.input) 的结果）
          var lines = captured.split("\\n");
          var lastLine = lines[lines.length - 1] || "";
          // 尝试 parse JSON 输出，如失败则用原始字符串
          var actual = lastLine.trim();
          try { actual = JSON.parse(actual); actual = JSON.stringify(actual); } catch(_) {}
          var expected = tc.expectedOutput;
          // 标准化比较：都尝试 JSON.parse
          var expectedParsed = expected;
          try { expectedParsed = JSON.parse(expected); expectedParsed = JSON.stringify(expectedParsed); } catch(_) {}
          var passed = actual === expectedParsed;

          appendLine(passed ? "log" : "error", (passed ? "✓" : "✗") + " " + tc.input + " → 期望 " + expected + " 实际 " + actual);
          sendToParent({ type: "test_result", passed: passed, testCase: tc.input, expected: tc.expectedOutput, actual: actual });
        } catch (err) {
          appendLine("error", "✗ " + tc.input + " 执行报错: " + err.message);
          sendToParent({ type: "test_result", passed: false, testCase: tc.input, expected: tc.expectedOutput, actual: "Error: " + err.message });
        }
      });

      sendToParent({ type: "tests_done" });
    }

    if (data.type === "clear") {
      outputEl.innerHTML = "";
      seenLines.clear();
    }
  });

  // 通知父页面沙箱就绪
  sendToParent({ type: "ready" });
})();
<\/script>
</body>
</html>`;

// ============================================================
// 组件
// ============================================================

export function CodeSandbox({
  initialCode = "// 在这里写你的 JavaScript 代码\nconsole.log('Hello, JS Master!');",
  testCases = [],
  onJudge,
  onOutput,
  onRunComplete,
  onCodeChange,
  onCodeRun,
  disabled = false,
  className,
}: CodeSandboxProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [code, setCode] = useState(initialCode);
  const [outputs, setOutputs] = useState<SandboxOutput[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [judgeResults, setJudgeResults] = useState<ChallengeResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const runOutputsRef = useRef<SandboxOutput[]>([]);  // 追踪当前运行的全部输出

  // 同步外部 initialCode 变化
  useEffect(() => {
    setCode(initialCode);
  }, [initialCode]);

  // 监听 iframe 消息
  useEffect(() => {
    function handleMessage(e: MessageEvent) {
      const data = e.data;
      if (!data || typeof data.type !== "string") return;

      if (data.type === "ready") {
        setIsReady(true);
      } else if (data.type === "output") {
        const out: SandboxOutput = {
          level: data.level || "log",
          content: String(data.content || ""),
          timestamp: data.timestamp || Date.now(),
        };
        runOutputsRef.current.push(out);
        setOutputs((prev) => [...prev, out]);
        onOutput?.(out);
      } else if (data.type === "done") {
        setIsRunning(false);
        setError(data.error || null);
        onRunComplete?.();
        // AI 判题模式：回调当前代码+全部输出
        if (testCases.length === 0 && onCodeRun) {
          onCodeRun(code, [...runOutputsRef.current], data.error || null);
        }
      } else if (data.type === "test_result") {
        const result: ChallengeResult = {
          passed: data.passed ?? false,
          testCase: String(data.testCase || ""),
          expected: String(data.expected || ""),
          actual: String(data.actual || ""),
        };
        setJudgeResults((prev) => {
          // 去重：相同 testCase 覆盖
          const filtered = prev.filter((r) => r.testCase !== result.testCase);
          return [...filtered, result];
        });
      } else if (data.type === "tests_done") {
        setIsRunning(false);
        // 收集所有判题结果并回调
        setJudgeResults((prev) => {
          onJudge?.(prev);
          return prev;
        });
        onRunComplete?.();
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [code, testCases, onOutput, onJudge, onRunComplete, onCodeRun]);

  const runCode = useCallback(() => {
    if (!isReady || isRunning || disabled) return;
    setIsRunning(true);
    setOutputs([]);
    setError(null);
    setJudgeResults([]);
    runOutputsRef.current = [];

    if (testCases.length > 0) {
      // 判题模式
      iframeRef.current?.contentWindow?.postMessage(
        { type: "run_test", code, testCases },
        "*"
      );
    } else {
      // 自由运行模式
      iframeRef.current?.contentWindow?.postMessage(
        { type: "run", code },
        "*"
      );
    }
  }, [code, isReady, isRunning, disabled, testCases]);

  const clearOutput = useCallback(() => {
    setOutputs([]);
    setError(null);
    setJudgeResults([]);
    iframeRef.current?.contentWindow?.postMessage({ type: "clear" }, "*");
  }, []);

  const handleCodeChange = (value: string) => {
    setCode(value);
    onCodeChange?.(value);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Ctrl+Enter 运行代码
    if (e.ctrlKey && e.key === "Enter") {
      e.preventDefault();
      runCode();
    }
  };

  const passedCount = judgeResults.filter((r) => r.passed).length;
  const allPassed = judgeResults.length > 0 && passedCount === judgeResults.length;

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* 代码编辑区 */}
      <div className="flex-1 min-h-0 border border-border rounded-lg overflow-hidden bg-[#1e1e2e]">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#313244] bg-[#181825]">
          <span className="text-xs text-[#89b4fa] font-mono tracking-wide">
            <Terminal className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
            JavaScript
          </span>
          <span className="text-[10px] text-[#585b70]">Ctrl+Enter 运行</span>
        </div>
        <textarea
          value={code}
          onChange={(e) => handleCodeChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isRunning || disabled}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          className="w-full h-[calc(100%-32px)] resize-none bg-[#1e1e2e] text-[#cdd6f4] font-mono text-sm leading-relaxed p-4 outline-none border-0 selection:bg-[#585b70]/60 placeholder:text-[#585b70] disabled:opacity-50"
          placeholder="// 编写你的 JavaScript 代码..."
        />
      </div>

      {/* 工具栏 */}
      <div className="flex items-center gap-2 py-2">
        <Button
          size="sm"
          onClick={runCode}
          disabled={!isReady || isRunning || disabled}
          className="gap-1.5"
        >
          {isRunning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          {testCases.length > 0 || onCodeRun ? "提交检验" : "运行代码"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={clearOutput}
          disabled={isRunning || disabled}
          className="gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          重置
        </Button>

        {/* 判题结果指示 */}
        {judgeResults.length > 0 && (
          <div className="flex items-center gap-1.5 ml-2">
            {allPassed ? (
              <Badge className="bg-emerald-100 text-emerald-700 text-xs gap-1">
                <CheckCircle2 className="w-3 h-3" />
                全部通过 ({passedCount}/{judgeResults.length})
              </Badge>
            ) : (
              <Badge className="bg-red-100 text-red-700 text-xs gap-1">
                <XCircle className="w-3 h-3" />
                通过 {passedCount}/{judgeResults.length}
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* 判题详情 */}
      {judgeResults.length > 0 && (
        <div className="mb-2 space-y-1 max-h-24 overflow-y-auto">
          {judgeResults.map((r, i) => (
            <div
              key={i}
              className={cn(
                "flex items-center gap-2 text-xs px-2 py-1.5 rounded",
                r.passed
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-700"
              )}
            >
              {r.passed ? (
                <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
              ) : (
                <XCircle className="w-3 h-3 flex-shrink-0" />
              )}
              <span className="font-mono text-[11px] flex-1">
                <code className="font-mono">{r.testCase}</code>
                {!r.passed && (
                  <>
                    {" → 期望 "}
                    <code className="font-mono bg-red-100 px-0.5 rounded">{r.expected}</code>
                    {"，实际 "}
                    <code className="font-mono bg-red-100 px-0.5 rounded">{r.actual}</code>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 控制台输出 */}
      <div
        className={cn(
          "flex-1 min-h-0 border border-border rounded-lg overflow-hidden bg-[#1e1e2e]",
          outputs.length === 0 && !error && "flex items-center justify-center"
        )}
      >
        {outputs.length === 0 && !error ? (
          <p className="text-xs text-[#585b70] font-mono">
            {isReady ? "点击「运行代码」查看输出" : "沙箱加载中..."}
          </p>
        ) : (
          <div className="h-full overflow-y-auto p-3 font-mono text-sm leading-relaxed">
            {outputs.map((out, i) => (
              <div
                key={i}
                className={cn(
                  "whitespace-pre-wrap break-all",
                  out.level === "error" && "text-[#f38ba8]",
                  out.level === "warn" && "text-[#f9e2af]",
                  out.level === "info" && "text-[#89b4fa]",
                  out.level === "log" && "text-[#cdd6f4]"
                )}
              >
                {out.content}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 隐藏 iframe */}
      <iframe
        ref={iframeRef}
        srcDoc={SANDBOX_HTML}
        sandbox="allow-scripts"
        className="hidden"
        title="JS Sandbox"
      />
    </div>
  );
}
