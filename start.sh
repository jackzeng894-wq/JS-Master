#!/usr/bin/env bash
# ============================================================
# JS Master — 一键启动脚本 (Bash / Git Bash / WSL)
# 用法: bash start.sh 或 ./start.sh
# ============================================================
set -e

echo -e "\033[36m╔══════════════════════════════════════════╗"
echo -e "║     JS Master — 一键启动                ║"
echo -e "╚══════════════════════════════════════════╝\033[0m"
echo ""

# ── 1. 清理僵尸进程 ──
echo -e "\033[33m[1/3] 清理端口占用...\033[0m"
for port in 3000 3001 3002; do
    if command -v npx &>/dev/null; then
        npx kill-port "$port" 2>/dev/null && echo -e "  端口 ${port} 已释放" || echo -e "  \033[90m端口 ${port} 空闲\033[0m"
    else
        # fallback: 用 netstat + taskkill (Windows)
        pid=$(netstat -ano 2>/dev/null | grep ":${port} " | awk '{print $5}' | head -1)
        if [ -n "$pid" ] && [ "$pid" != "0" ]; then
            taskkill //F //PID "$pid" 2>/dev/null && echo -e "  端口 ${port} (PID:${pid}) 已释放" || true
        else
            echo -e "  \033[90m端口 ${port} 空闲\033[0m"
        fi
    fi
done

# ── 2. 清理 .next 缓存 ──
echo ""
echo -e "\033[33m[2/3] 清理 .next 缓存...\033[0m"
if [ -d ".next" ]; then
    rm -rf .next
    echo -e "  \033[32m.next 目录已删除\033[0m"
else
    echo -e "  \033[90m.next 目录不存在，跳过\033[0m"
fi

# ── 3. 启动开发服务器 ──
echo ""
echo -e "\033[33m[3/3] 启动 Next.js 开发服务器...\033[0m"
echo ""
echo -e "  \033[36m学生端:  http://localhost:3000/student\033[0m"
echo -e "  \033[36m教师端:  http://localhost:3000/teacher\033[0m"
echo -e "  \033[36m图谱:    http://localhost:3000/student/knowledge-graph\033[0m"
echo ""
echo -e "\033[32m════════════════════════════════════════════\033[0m"
echo -e "\033[37m  按 Ctrl+C 停止服务器 (请勿直接关窗口!)\033[0m"
echo -e "\033[32m════════════════════════════════════════════\033[0m"
echo ""

npm run dev
