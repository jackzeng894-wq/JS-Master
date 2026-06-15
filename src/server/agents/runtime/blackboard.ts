/**
 * Blackboard — 会话级命名空间键值存储
 *
 * 黑板模式 (Blackboard Pattern)：所有智能体在会话中共享一个 Blackboard 实例，
 * 每个智能体在自己的命名空间下读写数据，也可以跨命名空间读取其他智能体的输出。
 *
 * 用途：
 * - Analyzer 写入 profileDelta → Profiler 读取
 * - GenOrchestrator 写入 resources → Guardian 读取
 * - 所有智能体通过 blackboard 共享会话上下文，无需直接传递参数
 */

import type { Blackboard as IBlackboard } from "@/server/agents/runtime/types";

export class Blackboard implements IBlackboard {
  private store = new Map<string, Map<string, unknown>>();
  readonly sessionId: string;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
  }

  get<T = unknown>(namespace: string, key: string): T | undefined {
    const ns = this.store.get(namespace);
    return ns?.get(key) as T | undefined;
  }

  set<T = unknown>(namespace: string, key: string, value: T): T | undefined {
    let ns = this.store.get(namespace);
    if (!ns) {
      ns = new Map();
      this.store.set(namespace, ns);
    }
    const prev = ns.get(key) as T | undefined;
    ns.set(key, value);
    return prev;
  }

  namespace(namespace: string): Record<string, unknown> {
    const ns = this.store.get(namespace);
    if (!ns) return {};
    const result: Record<string, unknown> = {};
    ns.forEach((v, k) => { result[k] = v; });
    return result;
  }

  delete(namespace: string, key: string): boolean {
    const ns = this.store.get(namespace);
    if (!ns) return false;
    return ns.delete(key);
  }

  has(namespace: string, key: string): boolean {
    const ns = this.store.get(namespace);
    if (!ns) return false;
    return ns.has(key);
  }

  namespaces(): string[] {
    return Array.from(this.store.keys());
  }

  snapshot(): Record<string, Record<string, unknown>> {
    const result: Record<string, Record<string, unknown>> = {};
    this.store.forEach((ns, nsName) => {
      const nsData: Record<string, unknown> = {};
      ns.forEach((v, k) => { nsData[k] = v; });
      result[nsName] = nsData;
    });
    return result;
  }

  clear(namespace?: string): void {
    if (namespace) {
      this.store.delete(namespace);
    } else {
      this.store.clear();
    }
  }
}
