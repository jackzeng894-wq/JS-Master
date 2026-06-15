"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * 全局 Error Boundary — 防止任何组件崩溃导致整个应用白屏。
 * 包裹在 layout.tsx 的 children 外层。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary] Caught:", error.message, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div className="flex items-center justify-center min-h-[400px] p-8">
          <div className="text-center max-w-md">
            <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
            <h2 className="text-lg font-heading font-semibold mb-2">
              页面出现了问题
            </h2>
            <p className="text-sm text-muted-foreground mb-6">
              {this.state.error?.message || "未知错误"}
            </p>
            <div className="flex items-center justify-center gap-3">
              <Button size="sm" variant="outline" onClick={this.handleReset}>
                重试
              </Button>
              <Button size="sm" onClick={this.handleReload}>
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                刷新页面
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
