/**
 * Orchestrator — 多智能体编排引擎
 *
 * 核心职责：
 * 1. Agent 工厂注册 — 通过 agentType 字符串查找并实例化 Agent
 * 2. spawn(agentType, input) — 创建单个 Agent 实例、初始化、执行
 * 3. spawnParallel(tasks) — 并行执行多个 Agent
 * 4. runWorkflow(definition) — 声明式工作流执行（支持 single/parallel 步骤）
 * 5. 事件发射 — 每个步骤发出 OrchestratorEvent（供前端 SSE 消费）
 *
 * 使用方式：
 *   const orch = new Orchestrator(sessionId, factory, llmClient);
 *   orch.onEvent(handler);  // 订阅事件
 *   const result = await orch.spawn("Analyzer", input);
 *   const results = await orch.spawnParallel([...]);
 *   const results = await orch.runWorkflow(workflowDef);
 */

import { EventEmitter } from "events";
import { Blackboard } from "@/server/agents/runtime/blackboard";
import { MessageBus } from "@/server/agents/runtime/bus";
import type { BaseAgent } from "@/server/agents/runtime/base";
import type { LlmClient } from "@/server/llm/client";
import type {
  AgentContext,
  AgentResult,
  AgentSpawner,
  OrchestratorEvent,
  OrchestratorEventHandler,
  WorkflowDefinition,
  WorkflowStep,
} from "@/server/agents/runtime/types";

// ============================================================
// Concurrency control — simple semaphore
// ============================================================

class Semaphore {
  private permits: number;
  private waiters: Array<() => void> = [];

  constructor(count: number) {
    this.permits = count;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }
    return new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  release(): void {
    if (this.waiters.length > 0) {
      const next = this.waiters.shift()!;
      // Release the next waiter asynchronously
      setImmediate(() => next());
    } else {
      this.permits++;
    }
  }
}

/** Agent factory: maps agentType string → Agent instance */
export type AgentFactory = (type: string) => BaseAgent | undefined;

interface SpawnTask {
  agentType: string;
  input: unknown;
  /** optional label for event emission */
  label?: string;
}

// ============================================================
// Orchestrator
// ============================================================

export class Orchestrator {
  readonly sessionId: string;
  private blackboard: Blackboard;
  private bus: MessageBus;
  private llm: LlmClient;
  private factory: AgentFactory;
  private emitter = new EventEmitter();
  private metadata: Record<string, unknown>;

  constructor(
    sessionId: string,
    factory: AgentFactory,
    llm: LlmClient,
    metadata?: Record<string, unknown>,
  ) {
    this.sessionId = sessionId;
    this.factory = factory;
    this.llm = llm;
    this.blackboard = new Blackboard(sessionId);
    this.bus = new MessageBus(sessionId);
    this.metadata = metadata ?? {};
    this.emitter.setMaxListeners(100);
  }

  // ---- Event subscription ----

  onEvent(handler: OrchestratorEventHandler): void {
    this.emitter.on("event", handler);
  }

  offEvent(handler: OrchestratorEventHandler): void {
    this.emitter.off("event", handler);
  }

  private emit(event: OrchestratorEvent): void {
    this.emitter.emit("event", event);
  }

  // ---- Context factory ----

  private createContext(agentId: string): AgentContext {
    return {
      blackboard: this.blackboard,
      bus: this.bus,
      llm: this.llm,
      sessionId: this.sessionId,
      metadata: { ...this.metadata },
      log: (level, msg, data) => {
        console[level](`[Orchestrator][${agentId}] ${msg}`, data ?? "");
      },
      orchestrator: this as unknown as AgentSpawner,
    };
  }

  // ---- Spawn single agent ----

  /**
   * 创建并运行单个 Agent。
   * 流程：factory(type) → init(context) → run(input)
   */
  async spawn(agentType: string, input: unknown): Promise<AgentResult> {
    const agent = this.factory(agentType);
    if (!agent) {
      return {
        success: false,
        data: null,
        error: `Unknown agent type: ${agentType}`,
        llmCalls: 0,
        durationMs: 0,
      };
    }

    const stepId = agent.identity.type;
    this.emit({
      type: "step_started",
      workflow: "spawn",
      stepId,
      agentType,
      agentId: agent.identity.id,
    });

    await agent.init(this.createContext(agent.identity.id));
    const result = await agent.run(input);

    if (result.success) {
      this.emit({
        type: "step_completed",
        workflow: "spawn",
        stepId,
        agentType,
        agentId: agent.identity.id,
        result,
      });
    } else {
      this.emit({
        type: "step_failed",
        workflow: "spawn",
        stepId,
        agentType,
        agentId: agent.identity.id,
        error: result.error ?? "Unknown error",
      });
    }

    return result;
  }

  // ---- Spawn parallel ----

  /**
   * 并行执行多个 Agent。
   * 所有 Agent 共享同一个 Blackboard 和 MessageBus。
   * 某个 Agent 失败不影响其他 Agent（返回 null 而非中断）。
   * 🆕 默认最大 3 并发，防止星火 API 限流。
   */
  async spawnParallel(
    tasks: SpawnTask[],
    maxConcurrency = 3,
  ): Promise<(AgentResult | null)[]> {
    const semaphore = new Semaphore(maxConcurrency);

    const results: (AgentResult | null)[] = new Array(tasks.length);

    const worker = async (task: SpawnTask, index: number) => {
      await semaphore.acquire();
      try {
        results[index] = await this.spawn(task.agentType, task.input);
      } catch (err) {
        this.emit({
          type: "step_failed",
          workflow: "spawnParallel",
          stepId: task.label ?? task.agentType,
          agentType: task.agentType,
          agentId: "unknown",
          error: err instanceof Error ? err.message : String(err),
        });
        results[index] = null;
      } finally {
        semaphore.release();
      }
    };

    await Promise.all(tasks.map((task, i) => worker(task, i)));
    return results;
  }

  // ---- Run workflow ----

  /**
   * 声明式工作流执行。
   *
   * single 步骤：顺序执行，上一步骤的输出写入黑板后，下一步骤可从黑板读取。
   * parallel 步骤：并行执行所有子 Agent，全部完成后才进入下一步骤。
   *
   * 示例：
   *   await orch.runWorkflow({
   *     name: "learning-pipeline",
   *     steps: [
   *       { id: "analyze", type: "single", agentType: "Analyzer", output: "delta" },
   *       { id: "profile", type: "single", agentType: "Profiler", output: "profile" },
   *     ]
   *   });
   */
  async runWorkflow(
    definition: WorkflowDefinition,
  ): Promise<Record<string, AgentResult>> {
    const results: Record<string, AgentResult> = {};

    this.emit({
      type: "workflow_started",
      workflow: definition.name,
      sessionId: this.sessionId,
    });

    try {
      let stepIndex = 0;
      for (const step of definition.steps) {
        stepIndex++;
        this.emit({
          type: "progress",
          workflow: definition.name,
          completed: stepIndex - 1,
          total: definition.steps.length,
          currentStep: step.id,
        });

        if (step.type === "single") {
          // Read input from blackboard if specified
          const input = step.input
            ? this.blackboard.namespace(step.input)
            : {};

          const result = await this.spawn(step.agentType, input);

          // Write result to blackboard under the output key
          this.blackboard.set(step.output, "result", result);
          this.blackboard.set(step.output, "data", result.data);
          results[step.id] = result;

          if (!result.success) {
            this.emit({
              type: "workflow_failed",
              workflow: definition.name,
              sessionId: this.sessionId,
              error: result.error ?? `Step ${step.id} failed`,
            });
            return results;
          }
        } else if (step.type === "parallel") {
          const tasks: SpawnTask[] = step.agents.map((a) => ({
            agentType: a.agentType,
            input: a.input ? this.blackboard.namespace(a.input) : {},
            label: a.output,
          }));

          const parallelResults = await this.spawnParallel(tasks);

          // Write each result to blackboard
          step.agents.forEach((a, i) => {
            const r = parallelResults[i];
            if (r) {
              this.blackboard.set(a.output, "result", r);
              this.blackboard.set(a.output, "data", r.data);
              results[`${step.id}.${a.output}`] = r;
            }
          });

          // Check failFast
          if (step.failFast !== false) {
            const firstFailure = parallelResults.find((r) => r && !r.success);
            if (firstFailure) {
              this.emit({
                type: "workflow_failed",
                workflow: definition.name,
                sessionId: this.sessionId,
                error: firstFailure.error ?? `Parallel step ${step.id} had a failure`,
              });
              return results;
            }
          }
        }
      }

      this.emit({
        type: "workflow_completed",
        workflow: definition.name,
        sessionId: this.sessionId,
        results,
      });

      return results;
    } catch (err) {
      this.emit({
        type: "workflow_failed",
        workflow: definition.name,
        sessionId: this.sessionId,
        error: err instanceof Error ? err.message : String(err),
      });
      return results;
    }
  }

  // ---- Accessors ----

  getBlackboard(): Blackboard {
    return this.blackboard;
  }

  getBus(): MessageBus {
    return this.bus;
  }
}
