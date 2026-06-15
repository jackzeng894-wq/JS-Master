"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";
import { Sparkles, LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleLogout = () => {
    logout();
    setShowLogoutConfirm(false);
    router.push("/login");
  };

  const goHome = () => {
    if (user?.role === "student") router.push("/student");
    else if (user?.role === "teacher") router.push("/teacher");
  };

  return (
    <header className="sticky top-0 z-20 h-14 border-b border-border bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
      <div className="flex items-center justify-between h-full px-6">
        {/* 左侧 Logo */}
        <button
          onClick={goHome}
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-heading font-semibold text-lg text-foreground">
            JS Master
          </span>
        </button>

        {/* 中间导航 */}
        <nav className="flex items-center gap-1">
          {user?.role === "student" && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/student")}
              >
                工作台
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/student/knowledge-graph")}
              >
                知识图谱
              </Button>
            </>
          )}
          {user?.role === "teacher" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/teacher")}
            >
              工作台
            </Button>
          )}
        </nav>

        {/* 右侧 */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <User className="w-4 h-4" />
            <span>{user?.name}</span>
            <span className="px-2 py-0.5 rounded-full text-xs bg-indigo-100 text-indigo-700">
              {user?.role === "student" ? "学生" : "教师"}
            </span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setShowLogoutConfirm(true)}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* 🆕 登出确认弹窗 */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowLogoutConfirm(false)}>
          <div className="bg-background rounded-2xl shadow-2xl max-w-sm w-full mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-heading font-semibold text-lg mb-2">确认退出</h3>
            <p className="text-sm text-muted-foreground mb-6">退出后对话记录将清空，确定要退出登录吗？</p>
            <div className="flex items-center justify-end gap-3">
              <Button variant="outline" size="sm" onClick={() => setShowLogoutConfirm(false)}>取消</Button>
              <Button size="sm" onClick={handleLogout}>确认退出</Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
