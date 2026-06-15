/**
 * 种子数据脚本
 * 插入预设用户和 18 个知识点
 */

const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const knowledgeNodes = [
  { id: "variables", name: "变量与数据类型", level: "beginner", category: "基础语法", description: "JavaScript 的基本数据类型和变量声明", parentId: null, prerequisites: [], orderIndex: 1 },
  { id: "operators", name: "运算符与表达式", level: "beginner", category: "基础语法", description: "算术、比较、逻辑运算符及表达式求值", parentId: null, prerequisites: ["variables"], orderIndex: 2 },
  { id: "control-flow", name: "流程控制", level: "beginner", category: "基础语法", description: "条件判断与循环控制语句", parentId: null, prerequisites: ["operators"], orderIndex: 3 },
  { id: "functions-basic", name: "函数基础", level: "beginner", category: "核心概念", description: "函数声明、参数、返回值与作用域入门", parentId: null, prerequisites: ["control-flow"], orderIndex: 4 },
  { id: "dom-basics", name: "DOM 基础", level: "beginner", category: "浏览器", description: "文档对象模型基础操作与事件入门", parentId: null, prerequisites: ["functions-basic"], orderIndex: 5 },
  { id: "events", name: "事件处理", level: "beginner", category: "浏览器", description: "事件监听、事件对象与事件委托", parentId: null, prerequisites: ["dom-basics"], orderIndex: 6 },
  { id: "scope", name: "作用域与执行上下文", level: "intermediate", category: "核心概念", description: "词法作用域、执行上下文栈与变量提升", parentId: null, prerequisites: ["functions-basic"], orderIndex: 7 },
  { id: "closure", name: "闭包", level: "intermediate", category: "核心概念", description: "闭包原理、应用场景与常见陷阱", parentId: null, prerequisites: ["scope"], orderIndex: 8 },
  { id: "prototype", name: "原型与继承", level: "intermediate", category: "核心概念", description: "原型链、构造函数与多种继承模式", parentId: null, prerequisites: ["functions-basic"], orderIndex: 9 },
  { id: "async-basics", name: "异步编程基础", level: "intermediate", category: "异步编程", description: "回调、事件循环与异步编程基本概念", parentId: null, prerequisites: ["functions-basic", "scope"], orderIndex: 10 },
  { id: "promise", name: "Promise 与 Async/Await", level: "intermediate", category: "异步编程", description: "Promise 链式调用、错误处理与 async/await 语法", parentId: null, prerequisites: ["async-basics"], orderIndex: 11 },
  { id: "es6-features", name: "ES6+ 核心特性", level: "intermediate", category: "语言进阶", description: "解构、展开运算符、箭头函数、模板字符串等", parentId: null, prerequisites: ["functions-basic"], orderIndex: 12 },
  { id: "modules", name: "模块化", level: "intermediate", category: "工程化", description: "ES Modules、CommonJS 与现代模块化方案", parentId: null, prerequisites: ["functions-basic", "es6-features"], orderIndex: 13 },
  { id: "event-loop", name: "事件循环机制", level: "advanced", category: "运行时原理", description: "宏任务、微任务与浏览器事件循环深度解析", parentId: null, prerequisites: ["promise", "async-basics"], orderIndex: 14 },
  { id: "v8-engine", name: "V8 引擎原理", level: "advanced", category: "运行时原理", description: "JIT 编译、隐藏类、内联缓存与垃圾回收", parentId: null, prerequisites: ["event-loop"], orderIndex: 15 },
  { id: "performance", name: "性能优化", level: "advanced", category: "工程化", description: "渲染优化、内存管理、代码分割与性能分析工具", parentId: null, prerequisites: ["event-loop"], orderIndex: 16 },
  { id: "design-patterns", name: "设计模式", level: "advanced", category: "工程化", description: "常见 JS 设计模式：观察者、单例、工厂、装饰器等", parentId: null, prerequisites: ["closure", "prototype"], orderIndex: 17 },
  { id: "typescript", name: "TypeScript 进阶", level: "advanced", category: "语言进阶", description: "泛型、条件类型、工具类型与声明文件编写", parentId: null, prerequisites: ["es6-features", "modules"], orderIndex: 18 },
];

async function main() {
  console.log("🌱 Starting seed...\n");

  // 清理
  await prisma.exerciseAttempt.deleteMany();
  await prisma.exercise.deleteMany();
  await prisma.learningRecord.deleteMany();
  await prisma.generatedResource.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.knowledgeNode.deleteMany();
  await prisma.user.deleteMany();

  // 用户
  console.log("👤 Creating users...");
  const studentUser = await prisma.user.create({
    data: {
      id: "student-demo",
      name: "张同学",
      role: "student",
    },
  });

  const teacherUser = await prisma.user.create({
    data: {
      id: "teacher-demo",
      name: "王老师",
      role: "teacher",
    },
  });

  // 学生画像
  console.log("📊 Creating student profile...");
  await prisma.studentProfile.create({
    data: {
      userId: studentUser.id,
      profileData: {
        knowledgeLevel: "intermediate",
        weakPoints: ["closure", "promise"],
        progress: {
          completed: ["variables", "operators", "control-flow", "functions-basic", "dom-basics", "events"],
          current: "scope",
          next: ["closure", "async-basics"],
        },
        learningFrequency: {
          avgDailyMinutes: 45,
          activeDaysPerWeek: 4,
          lastActiveAt: new Date().toISOString(),
        },
        resourcePreference: {
          document: 0.7,
          video: 0.5,
          practice: 0.9,
        },
        recentInterests: ["react", "frontend-interview"],
      },
      knowledgeScores: {
        variables: 95,
        operators: 90,
        "control-flow": 88,
        "functions-basic": 85,
        "dom-basics": 82,
        events: 80,
        scope: 62,
        closure: 35,
        prototype: 70,
        "async-basics": 55,
        promise: 40,
        "es6-features": 75,
        modules: 60,
        "event-loop": null,
        "v8-engine": null,
        performance: null,
        "design-patterns": null,
        typescript: null,
      },
    },
  });

  // 知识点
  console.log("📚 Creating knowledge nodes...");
  for (const node of knowledgeNodes) {
    await prisma.knowledgeNode.create({
      data: {
        id: node.id,
        name: node.name,
        level: node.level,
        category: node.category,
        description: node.description,
        parentId: node.parentId,
        prerequisites: JSON.stringify(node.prerequisites),
        orderIndex: node.orderIndex,
        materials: {
          explanation: `${node.name}是JavaScript中的重要${node.category}知识点。`,
          keyPoints: [],
          codeExample: "",
          commonPitfalls: [],
        },
      },
    });
  }

  console.log(`\n✅ Seed complete!`);
  console.log(`   Users: 2 (student-demo, teacher-demo)`);
  console.log(`   Knowledge Nodes: ${knowledgeNodes.length}`);
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
