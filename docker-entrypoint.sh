#!/bin/sh
set -e

echo "🔧 JS Master — Docker Entrypoint"
echo "=================================="

# 等待 MySQL 就绪 + 同步表结构
echo "⏳ 等待 MySQL 就绪并同步数据库表结构..."
RETRIES=0
MAX_RETRIES=30
until npx prisma db push --skip-generate 2>/dev/null; do
  RETRIES=$((RETRIES + 1))
  if [ $RETRIES -ge $MAX_RETRIES ]; then
    echo "❌ MySQL 超时未就绪，退出"
    exit 1
  fi
  echo "   MySQL 尚未就绪 (${RETRIES}/${MAX_RETRIES})，3秒后重试..."
  sleep 3
done
echo "✅ 数据库表结构已同步"

# 检查是否需要种子数据（只在新数据库时运行）
echo "🔍 检查是否需要种子数据..."
USER_COUNT=$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.count().then(c => { console.log(c); p.\$disconnect(); }).catch(() => { console.log(-1); p.\$disconnect(); });
" 2>/dev/null || echo "-1")

if [ "$USER_COUNT" = "0" ]; then
  echo "🌱 数据库为空，正在灌入种子数据..."
  npx tsx prisma/seed.ts && echo "✅ 种子数据灌入完成" || echo "⚠️  种子数据灌入失败"
elif [ "$USER_COUNT" = "-1" ]; then
  echo "⚠️  无法检查数据库状态，跳过种子检查"
else
  echo "✅ 数据库已有 ${USER_COUNT} 个用户，跳过种子数据"
fi

echo "🚀 启动 Next.js..."
exec "$@"
