"use client";

import { useRouter } from "next/navigation";
import { useAuthStore, type UserRole } from "@/stores/authStore";
import { motion } from "framer-motion";
import { BookOpen, GraduationCap, Sparkles, Users } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);

  const handleLogin = (role: UserRole) => {
    login(role);
    router.push(role === "student" ? "/student" : "/teacher");
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950">
      {/* 背景装饰 */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-60 w-60 rounded-full bg-indigo-400/10 blur-2xl" />
      </div>

      {/* 网格背景 */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:64px_64px]" />

      <div className="relative z-10 w-full max-w-4xl px-6">
        {/* Logo 区域 */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 mb-6 shadow-lg shadow-indigo-500/25">
            <Sparkles className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-4xl font-heading font-bold text-white mb-3">
            JS Master
          </h1>
          <p className="text-lg text-slate-300 max-w-md mx-auto">
            基于多智能体的个性化 JavaScript 学习系统
          </p>
        </motion.div>

        {/* 双卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 学生卡片 */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            whileHover={{ y: -4, scale: 1.02 }}
            className="group cursor-pointer"
            onClick={() => handleLogin("student")}
          >
            <div className="relative overflow-hidden rounded-2xl border border-indigo-500/30 bg-white/5 backdrop-blur-sm p-8 hover:bg-white/10 transition-colors duration-200">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-500" />
              <div className="w-14 h-14 rounded-xl bg-indigo-500/20 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-200">
                <GraduationCap className="w-7 h-7 text-indigo-300" />
              </div>
              <h2 className="text-2xl font-heading font-semibold text-white mb-3">
                我是学生
              </h2>
              <ul className="space-y-2 text-sm text-slate-300 mb-6">
                <li className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-400 flex-shrink-0" />
                  构建个人学习画像
                </li>
                <li className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400 flex-shrink-0" />
                  生成六种专属学习资源
                </li>
                <li className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-indigo-400 flex-shrink-0" />
                  个性化学习路径规划
                </li>
              </ul>
              <button className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-600 text-white font-medium text-sm hover:from-indigo-400 hover:to-indigo-500 transition-all duration-200 shadow-lg shadow-indigo-500/20">
                以学生身份登录
              </button>
            </div>
          </motion.div>

          {/* 教师卡片 */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            whileHover={{ y: -4, scale: 1.02 }}
            className="group cursor-pointer"
            onClick={() => handleLogin("teacher")}
          >
            <div className="relative overflow-hidden rounded-2xl border border-violet-500/30 bg-white/5 backdrop-blur-sm p-8 hover:bg-white/10 transition-colors duration-200">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500 to-purple-500" />
              <div className="w-14 h-14 rounded-xl bg-violet-500/20 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-200">
                <Users className="w-7 h-7 text-violet-300" />
              </div>
              <h2 className="text-2xl font-heading font-semibold text-white mb-3">
                我是老师
              </h2>
              <ul className="space-y-2 text-sm text-slate-300 mb-6">
                <li className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-violet-400 flex-shrink-0" />
                  查看班级学情仪表盘
                </li>
                <li className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-400 flex-shrink-0" />
                  管理教学资源与课件
                </li>
                <li className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-violet-400 flex-shrink-0" />
                  发现预警学生并干预
                </li>
              </ul>
              <button className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-500 to-violet-600 text-white font-medium text-sm hover:from-violet-400 hover:to-violet-500 transition-all duration-200 shadow-lg shadow-violet-500/20">
                以教师身份登录
              </button>
            </div>
          </motion.div>
        </div>

        {/* 底部 */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="text-center text-sm text-slate-400 mt-10"
        >
          AI 驱动 · 多智能体协同 · 因材施教
        </motion.p>
      </div>
    </div>
  );
}
