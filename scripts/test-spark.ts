/**
 * 星火 API 连通性测试 — 零依赖版本
 * npx tsx scripts/test-spark.ts
 */
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

import { sparkChat } from "../src/server/llm/spark";

async function main() {
  console.log("=== 星火 API 连通性测试 (零依赖 TlsWebSocket) ===\n");
  console.log(`APP_ID: ${process.env.SPARK_APP_ID}`);

  try {
    const result = await sparkChat(
      [{ role: "user", content: "用一句话解释JavaScript闭包。" }],
      { temperature: 0.5, maxTokens: 512 }
    );
    console.log(`\n✅ 成功!\n回复: ${result}`);
  } catch (e) {
    console.error(`❌ 失败:`, e);
    process.exit(1);
  }
}

main();
