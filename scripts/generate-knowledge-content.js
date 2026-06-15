// 生成知识图谱学习内容 JSON
// 所有 content 字符串在此 JS 文件中编写，由 Node.js 自动处理 JSON 转义
const fs = require('fs');
const path = require('path');

const content = {
  nodes: {
    "variables": {
      diagram: `graph TD
  A[JavaScript 数据类型] --> B[基本类型 Primitive]
  A --> C[引用类型 Reference]
  B --> B1[string 字符串]
  B --> B2[number 数字]
  B --> B3[boolean 布尔]
  B --> B4[undefined]
  B --> B5[null]
  B --> B6[symbol 符号]
  B --> B7[bigint 大整数]
  C --> C1[Object 对象]
  C --> C2[Array 数组]
  C --> C3[Function 函数]
  D[变量声明方式] --> D1[var: 函数作用域,允许重复声明]
  D --> D2[let: 块级作用域,不可重复声明]
  D --> D3[const: 块级作用域,不可重新赋值]
  style B fill:#e1f5fe
  style C fill:#fff3e0
  style D fill:#e8f5e9`,
      explanation: `变量是 JavaScript 中最基础的概念，可以理解为给数据起一个名字，方便后续引用和操作。JavaScript 是动态类型语言，同一个变量在不同时刻可以存储不同类型的值，这带来了灵活性但也容易引发隐式类型转换的 bug。

现代 JavaScript（ES6+）提供了三种变量声明方式：var 是最古老的，具有函数作用域和变量提升特性，容易造成意外覆盖；let 和 const 是 ES6 引入的，具有块级作用域，更安全可控。const 声明常量，一旦赋值不可修改（但对象属性仍可改），是推荐的首选声明方式。

JavaScript 的数据类型分为两大类：基本类型（Primitive）存储在栈内存，按值访问，比较时比较的是值本身；引用类型（Reference）存储在堆内存，变量保存的是内存地址引用，比较时比较的是引用地址。这个区别非常重要，直接影响到函数传参和对象复制的行为。初学者常见误区是认为 null 是对象（typeof null === 'object' 是历史遗留 bug），以及不理解 undefined 和 null 的区别——undefined 表示变量未赋值，null 表示有意为空。`,
      codeExample: `// ===== 变量声明 =====
let name = '小明';           // 可重新赋值
const age = 18;             // 不可重新赋值（推荐默认使用）
var old = '不推荐';          // 函数作用域，有提升问题

// ===== 基本类型 =====
const str = 'Hello';         // string
const num = 42;              // number（不区分整数和浮点数）
const isDone = true;         // boolean
let nothing;                 // undefined（声明但未赋值）
const empty = null;          // null（明确表示为空）
const unique = Symbol('id'); // symbol（唯一标识符）
const big = 9007199254740993n; // bigint（超大整数，结尾加 n）

// ===== 类型检测 =====
console.log(typeof str);     // 'string'
console.log(typeof num);     // 'number'
console.log(typeof nothing); // 'undefined'
console.log(typeof empty);   // 'object' —— 历史遗留bug！
console.log(typeof unique);  // 'symbol'

// ===== 引用类型 =====
const obj = { name: '张三', score: 95 };  // 对象（键值对集合）
const arr = [1, 2, 3, 'hello'];          // 数组（也是对象）
const fn = function greet() { };          // 函数（可调用对象）

// ===== 值传递 vs 引用传递 =====
let a = 10;
let b = a;       // 基本类型：复制值，b=10，独立于 a
b = 20;
console.log(a);  // 10 —— a 不受影响

const obj1 = { x: 1 };
const obj2 = obj1; // 引用类型：复制引用地址，指向同一个对象
obj2.x = 2;
console.log(obj1.x); // 2 —— obj1 被影响了！`
    },

    "operators": {
      diagram: `graph LR
  A[运算符分类] --> B[算术运算符]
  A --> C[比较运算符]
  A --> D[逻辑运算符]
  A --> E[赋值运算符]
  A --> F[其他运算符]
  B --> B1[+ - * / % **]
  C --> C1[== === != !== > < >= <=]
  D --> D1[&& || ! ??]
  E --> E1[= += -= *= /=]
  F --> F1[typeof instanceof ?: ...]
  style A fill:#e3f2fd
  style B fill:#fff9c4
  style C fill:#fff9c4
  style D fill:#fff9c4
  style E fill:#fff9c4
  style F fill:#fff9c4`,
      explanation: `运算符是连接变量和字面量形成表达式的桥梁。JavaScript 的运算符体系比较丰富，理解优先级和结合性是写出正确表达式的关键。

算术运算符中，+ 作为加法运算符的同时也是字符串连接符，当操作数中有一个是字符串时，+ 会执行拼接而非数学加法，这是最常见的隐式转换陷阱。求幂运算符 **（ES7）可以替代 Math.pow()。取余 % 常用于判断奇偶或循环计数。

比较运算符中，== 会进行类型转换后再比较（'5' == 5 为 true），而 === 既比较值也比较类型，不会做类型转换，因此强烈推荐始终使用 === 和 !==。NaN 是一个特殊值，它不等于任何值包括它自己，需要用 Number.isNaN() 判断。

逻辑运算符 && 和 || 不仅返回布尔值，还会返回其中一个操作数，这叫短路求值。|| 可以用来设置默认值，但 0、''、false 会被误判，因此 ES2020 引入了 ??（空值合并运算符），只有当左侧是 null 或 undefined 时才取右侧值。三目运算符 ?: 是 if-else 的表达式版本，适合简短的条件赋值。`,
      codeExample: `// ===== 算术运算符 =====
console.log(5 + 3);    // 8
console.log(5 - 3);    // 2
console.log(5 * 3);    // 15
console.log(5 / 2);    // 2.5（注意：JS 不区分整数除法）
console.log(5 % 2);    // 1（取余，常用于判断奇偶）
console.log(2 ** 10);  // 1024（ES7 求幂，等价于 Math.pow(2,10)）

// 陷阱：+ 的字符串拼接
console.log(5 + '5');       // '55' —— 数字被转为字符串！
console.log(5 + 5 + '5');   // '105' —— 从左到右，先加后拼接
console.log('5' + 5 + 5);   // '555' —— 从左到右，全程拼接

// ===== 比较运算符（推荐只用 === 和 !==）=====
console.log(5 == '5');   // true —— 类型转换后相等
console.log(5 === '5');  // false —— 类型不同，直接不等
console.log(NaN === NaN); // false —— 特殊！需用 Number.isNaN()
console.log(Object.is(NaN, NaN)); // true —— ES6 更精确的比较

// ===== 逻辑运算符与短路求值 =====
const name = '' || '匿名用户';     // '匿名用户' —— '' 被视为 falsy
const name2 = '' ?? '匿名用户';    // '' —— '' 不是 null/undefined，保留
const count = 0 || 10;             // 10 —— 0 也是 falsy！
const count2 = 0 ?? 10;            // 0 —— ?? 只判断 null/undefined
const user = null && user.name;    // null —— 短路，不会报错

// 三目运算符
const level = 85;
const grade = level >= 90 ? '优秀' : level >= 60 ? '及格' : '不及格';
console.log(grade); // '及格'`
    },

    "control-flow": {
      diagram: `graph TD
  A[流程控制] --> B[条件分支]
  A --> C[循环结构]
  A --> D[跳转语句]
  B --> B1[if...else if...else]
  B --> B2[switch...case]
  B --> B3[三目运算符 ?:]
  C --> C1[for 循环]
  C --> C2[while 循环]
  C --> C3[do...while 循环]
  C --> C4[for...of / for...in]
  D --> D1[break 跳出循环]
  D --> D2[continue 跳过本次]
  D --> D3[return 函数返回]
  style A fill:#ede7f6
  style B fill:#e8eaf6
  style C fill:#e8eaf6
  style D fill:#fce4ec`,
      explanation: `流程控制决定了代码的执行路径。在任何一个编程语言中，条件判断和循环都是最核心的控制结构。JavaScript 提供了丰富的流程控制语法，每种都有其最适合的使用场景。

if...else 是最基本的条件分支，可以嵌套使用但层级不宜过深。当需要检查同一个变量的多个可能值时，switch...case 比多层 if 更清晰，但要注意每个 case 后必须加 break 防止穿透，除非你确实需要贯通执行。

循环方面，最常用的是 for 循环，适用于已知循环次数的场景。while 适合未知次数、依赖条件判断的场景，比如等待用户输入。do...while 保证至少执行一次。ES6 引入的 for...of 是遍历可迭代对象（数组、字符串、Map、Set 等）的最佳方式，写法简洁且支持 break/continue。for...in 用于遍历对象属性，但会遍历原型链上的属性，需要用 hasOwnProperty 过滤。

常见的误区包括：在循环中忘记更新循环变量导致死循环；switch 中漏写 break；以及误用 for...in 遍历数组（它遍历的是索引字符串而非值，且顺序不保证）。现代开发中，数组的 forEach/map/filter 等高阶方法在很多场景下比传统循环更优雅。`,
      codeExample: `// ===== 条件分支 =====
const score = 85;
if (score >= 90) {
  console.log('优秀');
} else if (score >= 75) {
  console.log('良好');
} else if (score >= 60) {
  console.log('及格');
} else {
  console.log('不及格');
}

// switch（适合多值判断）
const day = new Date().getDay();
switch (day) {
  case 0: console.log('周日'); break;      // break 防止穿透
  case 6: console.log('周六'); break;
  default: console.log('工作日');            // 默认分支
}

// ===== for 循环 =====
for (let i = 0; i < 5; i++) {
  if (i === 2) continue;  // 跳过 i=2
  if (i === 4) break;     // 提前退出
  console.log(i);          // 输出 0, 1, 3
}

// ===== while 循环 =====
let count = 3;
while (count > 0) {
  console.log(count);  // 3, 2, 1
  count--;
}

// do...while：至少执行一次
let x = 0;
do {
  console.log('至少执行一次');
} while (x > 0);

// ===== for...of（推荐用于遍历数组/可迭代对象）=====
const fruits = ['苹果', '香蕉', '橘子'];
for (const fruit of fruits) {
  console.log(fruit);  // 直接拿到值
}

// for...in：遍历对象属性（含原型链！）
const person = { name: '小红', age: 20 };
for (const key in person) {
  if (Object.hasOwn(person, key)) { // 过滤原型属性
    console.log(key, person[key]);
  }
}`
    },

    "functions-basic": {
      diagram: `graph TD
  A[函数定义方式] --> B[函数声明]
  A --> C[函数表达式]
  A --> D[箭头函数 ES6]
  B --> B1[function fnName{...} / 会被提升hoisting]
  C --> C1[const fn = function{...} / 不会提升]
  D --> D1[const fn = (...) => {...} / 无自己的this/arguments]
  E[函数组成部分] --> E1[参数 parameters]
  E --> E2[函数体 body]
  E --> E3[返回值 return]
  E1 --> E1a[默认参数: fn(x=1)]
  E1 --> E1b[剩余参数: fn(...args)]
  E3 --> E3a[无return返回undefined]
  style A fill:#e8f5e9
  style E fill:#fff3e0`,
      explanation: `函数是 JavaScript 的一等公民（First-Class Citizen），这意味着函数可以赋值给变量、作为参数传递、作为返回值返回——这是函数式编程和许多高级模式的基础。

JavaScript 有三种主要定义函数的方式。函数声明（function fnName(){}）会被提升（hoisting），可以在声明之前调用，这在组织代码时很灵活。函数表达式（const fn = function(){}）不会被提升，更加可控。箭头函数（() => {}）是 ES6 引入的简洁语法，它不仅写法更短，而且不绑定自己的 this、arguments、super 和 new.target，这让它在回调场景和 React 组件中非常受欢迎——但同时也意味着箭头函数不能用作构造函数，也不能用于需要动态 this 的场景（如事件处理中的 this）。

函数的参数机制很灵活：ES6 支持默认参数值（function fn(x=1){}），可以用剩余参数（...args）收集多余参数为数组从而替代 arguments 对象。JavaScript 的函数参数是按值传递的——基本类型传递值的副本，引用类型传递引用的副本（指向同一对象）。

函数体中的 return 语句决定了函数的产出。如果函数没有 return 或者只有 return 没有值，函数返回 undefined。箭头函数如果只有一条表达式，可以省略花括号和 return，实现隐式返回。`,
      codeExample: `// ===== 三种定义方式 =====
// 1. 函数声明 —— 会被提升
console.log(add(2, 3)); // 5 —— 可以在声明前调用！
function add(a, b) {
  return a + b;
}

// 2. 函数表达式 —— 不会提升
const multiply = function (a, b) {
  return a * b;
};

// 3. 箭头函数 —— 更简洁，无自己的 this
const subtract = (a, b) => a - b; // 单行可省略 {} 和 return
const greet = name => \`你好，\${name}！\`; // 单参数可省略 ()

// ===== 参数特性 =====
// 默认参数
function createUser(name, role = '学生') {
  return { name, role };
}
console.log(createUser('小明')); // { name: '小明', role: '学生' }

// 剩余参数（替代 arguments）
function sum(...numbers) {
  return numbers.reduce((total, n) => total + n, 0);
}
console.log(sum(1, 2, 3, 4, 5)); // 15

// ===== 函数作为一等公民 =====
// 函数作为参数（回调）
function doTwice(action, value) {
  return action(action(value));
}
const result = doTwice(x => x * 2, 3);
console.log(result); // 12 → (3*2)*2

// 函数作为返回值（高阶函数）
function createMultiplier(factor) {
  return (num) => num * factor;  // 返回一个函数，记住 factor
}
const double = createMultiplier(2);
const triple = createMultiplier(3);
console.log(double(5)); // 10
console.log(triple(5)); // 15`
    },

    "dom-basics": {
      diagram: `graph TD
  A[浏览器环境] --> B[window 全局对象]
  B --> C[document]
  C --> D[DOM 树]
  D --> E[html 根节点]
  E --> F[head]
  E --> G[body]
  G --> H[div]
  G --> I[p]
  H --> J[span]
  K[DOM 操作核心 API] --> K1[querySelector 选择元素]
  K --> K2[createElement 创建元素]
  K --> K3[appendChild / remove 增删节点]
  K --> K4[textContent / innerHTML 内容修改]
  K --> K5[classList.add/remove 样式操作]
  K --> K6[getAttribute / setAttribute 属性]
  style A fill:#e3f2fd
  style D fill:#e8f5e9
  style K fill:#fff3e0`,
      explanation: `DOM（Document Object Model，文档对象模型）是浏览器将 HTML 文档解析成的树形结构。JavaScript 通过 DOM API 操作这棵树，实现页面的动态变化——可以说，DOM 是 JavaScript 与网页交互的桥梁。

DOM 树中的每个 HTML 标签都是一个节点（Node），节点之间有父子关系和兄弟关系。最常用的节点类型是元素节点（Element），此外还有文本节点、注释节点等。document 对象是 DOM 操作的入口，它提供了大量的查询方法。

元素选择是 DOM 操作的第一步。推荐优先使用 querySelector（返回第一个匹配元素）和 querySelectorAll（返回静态 NodeList），它们支持 CSS 选择器语法，功能强大且一致性好。相比之下，传统的 getElementById 速度快但功能单一，getElementsByClassName 返回的是动态集合（live collection），性能开销较大。

创建和插入节点是动态页面的基础：createElement 创建新元素，然后通过 appendChild、insertBefore 或更现代的 append/prepend 方法插入到 DOM 树中。删除节点可以用 removeChild 或现代 API remove()。注意频繁的 DOM 操作是性能瓶颈——浏览器每次修改 DOM 都可能触发重排（reflow）和重绘（repaint），批量操作时建议使用 DocumentFragment 或先操作离线节点再一次性插入。

innerHTML 虽然方便但存在 XSS 安全风险，设置文本内容时优先使用 textContent。classList API 提供了 add/remove/toggle/contains 方法，比直接操作 className 字符串更优雅。`,
      codeExample: `// ===== 元素选择 =====
const title = document.querySelector('.title');        // 第一个 .title 元素
const allBtns = document.querySelectorAll('.btn');      // 所有 .btn（静态 NodeList）
const app = document.getElementById('app');            // 按 id 选择（最快）
const items = document.getElementsByClassName('item'); // 动态集合，会随 DOM 变化

// ===== 创建与插入节点 =====
const card = document.createElement('div');   // 创建元素
card.className = 'card';                       // 设置类名
card.classList.add('active', 'rounded');       // classList 批量添加
card.textContent = '这是一张卡片';              // 安全设置文本（防 XSS）
card.setAttribute('data-id', '001');           // 设置自定义属性

const container = document.querySelector('#container');
container.appendChild(card);                   // 插入到容器末尾

// ===== 删除节点 =====
card.remove();  // 现代 API，直接移除自身

// ===== 遍历与修改 =====
// 遍历 NodeList
const taskItems = document.querySelectorAll('.task-item');
taskItems.forEach((item, index) => {
  item.textContent = \`任务 \${index + 1}: \${item.textContent}\`;
});

// 修改样式
card.style.backgroundColor = '#f0f0f0';
card.style.cssText = 'padding: 16px; margin: 8px;'; // 批量设置

// 读取属性
const dataId = card.getAttribute('data-id'); // '001'
const hasActive = card.classList.contains('active'); // true

// ===== DocumentFragment 批量操作（性能优化）=====
const fragment = document.createDocumentFragment();
for (let i = 0; i < 100; i++) {
  const li = document.createElement('li');
  li.textContent = \`第 \${i + 1} 项\`;
  fragment.appendChild(li);
}
document.querySelector('ul').appendChild(fragment); // 只触发一次重排`
    },

    "events": {
      diagram: `sequenceDiagram
  participant U as 用户
  participant B as 浏览器
  participant D as DOM树
  participant J as JS引擎
  U->>B: 点击按钮
  B->>D: 创建事件对象 Event
  D->>D: 捕获阶段 (从外到内)
  Note over D: window → document → body → button
  D->>D: 目标阶段 (到达button)
  D->>D: 冒泡阶段 (从内到外)
  Note over D: button → body → document → window
  D->>J: 触发绑定的处理器
  J->>J: 执行 event handler
  J->>B: 更新 DOM (如果需要)
  B->>U: 渲染更新后的页面`,
      explanation: `事件处理让网页从静态展示变成可以互动的应用。浏览器中的一切用户操作——点击、滚动、键盘输入、窗口大小改变——都会产生事件，JavaScript 通过监听这些事件来响应用户行为。

事件在 DOM 中的传播分为三个阶段：捕获阶段（从 window 向下经过祖先元素到达目标）、目标阶段（到达触发事件的元素本身）、冒泡阶段（从目标向上冒泡回 window）。大多数事件处理器默认在冒泡阶段执行，因为这样更符合直觉——点击按钮时先处理按钮自己的逻辑，再逐级向上通知。addEventListener 的第三个参数设置为 true 可以让处理器在捕获阶段触发。

事件委托（Event Delegation）是一个非常重要的性能优化技巧。与其给每个子元素分别绑定事件，不如把事件处理器绑定在公共的父元素上，然后通过 event.target 判断实际点击的是哪个子元素。这在处理动态增删的列表元素时尤其有用——新添加的元素自动「继承」了父元素上的事件处理器。

event.preventDefault() 阻止浏览器的默认行为（如阻止链接跳转、表单提交）；event.stopPropagation() 阻止事件继续传播（即停止冒泡）。需要谨慎使用 stopPropagation，它可能导致其他依赖冒泡的功能失效。常见误区是在事件回调中使用箭头函数然后期望 this 指向触发事件的元素——箭头函数的 this 是词法作用域决定的，应使用 event.target 或 event.currentTarget 来获取相关元素。`,
      codeExample: `// ===== 绑定事件监听器 =====
const button = document.querySelector('#submitBtn');
button.addEventListener('click', function (event) {
  // event.target —— 实际点击的元素
  // event.currentTarget —— 绑定监听器的元素（此处=button）
  // this —— 指向 currentTarget（仅普通函数，箭头函数的this不行）
  console.log('按钮被点击！', event.type);  // 'click'
  event.preventDefault();  // 阻止默认行为（如表单提交）
});

// ===== 事件委托（核心优化技巧）=====
const list = document.querySelector('#todoList');
list.addEventListener('click', (event) => {
  const target = event.target;
  // 判断点击的是否是删除按钮（即使列表动态增删也有效）
  if (target.matches('.delete-btn')) {
    target.closest('.todo-item')?.remove();
  }
  if (target.matches('.check-btn')) {
    target.closest('.todo-item')?.classList.toggle('done');
  }
});

// ===== 事件传播控制 =====
const outer = document.querySelector('.outer');
const inner = document.querySelector('.inner');

outer.addEventListener('click', () => console.log('外层冒泡'));
inner.addEventListener('click', (e) => {
  console.log('内层');
  e.stopPropagation(); // 阻止冒泡：外层不会触发
});

// 捕获阶段（第三个参数 = true）
outer.addEventListener('click', () => console.log('外层捕获'), true);
// 点击 inner 输出顺序：外层捕获 → 内层 → （外层冒泡被 stopPropagation 阻止）

// ===== 常见事件类型 =====
// 表单相关
input.addEventListener('input', (e) => console.log(e.target.value)); // 实时输入
form.addEventListener('submit', (e) => { e.preventDefault(); /* 自定义处理 */ });

// 键盘事件
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') console.log('ESC 按下');
  if (e.ctrlKey && e.key === 's') { e.preventDefault(); /* 自定义保存 */ }
});

// 一次性事件（执行后自动解绑）
button.addEventListener('click', () => console.log('只执行一次'), { once: true });`
    },

    "scope": {
      diagram: `graph TD
  A[词法作用域 Lexical Scope] --> B[全局作用域 Global]
  A --> C[函数作用域 Function]
  A --> D[块级作用域 Block ES6]
  B --> B1[var 声明 / 函数声明]
  B --> B2[任何地方都可访问]
  C --> C1[var 声明的变量]
  C --> C2[函数内均可访问]
  D --> D1[let / const 声明的变量]
  D --> D2[仅花括号内可访问]
  E[作用域链 Scope Chain] --> E1[内层可访问外层]
  E --> E2[外层不能访问内层]
  E --> E3[查找变量时沿着链逐级向上]
  F[变量提升 Hoisting] --> F1[var: 提升声明,初始化为undefined]
  F --> F2[function: 整体提升]
  F --> F3[let/const: 提升但进入TDZ暂死区]
  style D fill:#e8f5e9
  style F fill:#fce4ec`,
      explanation: `作用域规定了变量在代码的哪些区域可以被访问。理解作用域是写出可维护 JavaScript 代码、避免变量污染和意外覆盖的关键。JavaScript 采用词法作用域（也叫静态作用域），这意味着作用域在代码编写时就已经确定，由函数或代码块的位置决定，而不是运行时动态决定的。

ES6 之前，JavaScript 只有全局作用域和函数作用域。var 声明的变量属于函数作用域，在函数内任意位置都可见——甚至在声明之前就可以访问到 undefined，这就是所谓的变量提升。这种设计容易导致意料之外的行为，比如 for 循环中用 var 声明的计数器会泄露到循环外部。

ES6 引入了块级作用域，let 和 const 声明的变量只在最近的一对花括号内有效。这不仅解决了循环变量泄露的问题，还引入了暂时性死区（TDZ）：在变量声明之前访问它会导致 ReferenceError 而非返回 undefined，这能更早暴露编码错误。

作用域链决定了变量的查找规则：当在某个作用域中查找变量时，如果当前作用域没有，JavaScript 引擎会沿着作用域链一层一层向上查找，直到全局作用域。如果全局作用域也找不到（非严格模式下）会意外创建全局变量，严格模式下则抛出错误。理解作用域链也是理解闭包的前提——闭包的原理就是内层函数通过作用域链保持着对外层函数变量的引用。`,
      codeExample: `// ===== 块级作用域 (let/const) vs 函数作用域 (var) =====
{
  var a = 'var 声明';     // 函数作用域，块外可访问
  let b = 'let 声明';     // 块级作用域，块外不可访问
  const c = 'const 声明'; // 块级作用域，块外不可访问
}
console.log(a); // 'var 声明' —— var 泄露到块外
// console.log(b); // ❌ ReferenceError —— b 只在大括号内有效

// ===== 变量提升 vs 暂时性死区 =====
console.log(hoistedVar);  // undefined —— var 提升但未赋值
// console.log(hoistedLet); // ❌ ReferenceError —— let 在 TDZ 暂死区
var hoistedVar = 'var';
let hoistedLet = 'let';

// ===== 作用域链：内层访问外层 =====
const globalVar = '我是全局';
function outer() {
  const outerVar = '我是外层';
  function inner() {
    const innerVar = '我是内层';
    console.log(innerVar);  // '我是内层' —— 自己作用域
    console.log(outerVar);  // '我是外层' —— 沿作用域链向上找
    console.log(globalVar); // '我是全局' —— 继续向上到全局
  }
  inner();
  // console.log(innerVar); // ❌ 外层不能访问内层变量
}
outer();

// ===== 经典问题：循环中的 var vs let =====
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log('var:', i), 100);
}
// 输出 3, 3, 3 —— 循环结束 i=3，所有回调共享同一个 i

for (let j = 0; j < 3; j++) {
  setTimeout(() => console.log('let:', j), 100);
}
// 输出 0, 1, 2 —— 每次迭代创建新的块作用域，j 被绑定到各自的副本`
    },

    "closure": {
      diagram: `graph TD
  A[闭包 Closure] --> B[定义: 函数 + 其词法环境]
  A --> C[原理: 作用域链保持对外层变量引用]
  A --> D[常见场景]
  D --> D1[数据私有化 / 模块模式]
  D --> D2[函数工厂 / 柯里化]
  D --> D3[回调函数保持状态]
  D --> D4[React useState 原理]
  A --> E[常见陷阱]
  E --> E1[循环中创建闭包]
  E --> E2[内存泄漏]
  style A fill:#e8eaf6
  style D fill:#e8f5e9
  style E fill:#fce4ec`,
      explanation: `闭包是 JavaScript 最重要也最容易被误解的概念之一。简而言之，闭包就是函数能够「记住」并访问它被创建时所在的作用域（词法环境），即使这个函数在别处被调用。由于 JavaScript 函数是一等公民，你可以把函数作为返回值或参数传递，这就产生了闭包。

闭包的原理直接建立在作用域链之上：当一个函数被创建时，它内部保存了一个对创建时外部词法环境的引用。即使外部函数已经执行完毕，只要内部函数还存在（被外部变量持有），这个引用就阻止了垃圾回收，外部函数的变量就不会被销毁。

闭包在实战中无处不在。最常见的使用场景是数据私有化——JavaScript 没有原生的 private 关键字，但通过闭包可以创建只能通过特定方法访问的私有变量，这就是经典的模块模式（Revealing Module Pattern）。函数柯里化和偏应用函数也是闭包的典型应用，通过预填充部分参数来创建更专用的函数。React 的 useState Hook 底层原理也利用了闭包来保持组件的状态。

常见陷阱有两个。一是循环中创建闭包，如果使用 var，所有闭包会共享同一个循环变量（详见作用域小节），解决方法是使用 let 或 IIFE。二是闭包导致的内存泄漏——如果不再需要的闭包仍被全局变量引用，它所持有的整个词法环境都无法被垃圾回收。在 DOM 操作中尤其需要注意，如果闭包引用了已被移除的 DOM 元素，这个元素在内存中仍会存在。`,
      codeExample: `// ===== 闭包基础：内层函数记住外层变量 =====
function createCounter() {
  let count = 0; // 私有变量，外部无法直接访问
  return {
    increment: () => ++count,
    decrement: () => --count,
    getValue: () => count,
  };
}
const counter = createCounter();
console.log(counter.increment()); // 1
console.log(counter.increment()); // 2
console.log(counter.decrement()); // 1
console.log(counter.getValue());  // 1
// console.log(counter.count);    // undefined —— count 是私有的

// ===== 函数工厂（柯里化）=====
function multiply(a) {
  return function (b) {
    return a * b; // 内层函数记住了参数 a
  };
}
const double = multiply(2);
const triple = multiply(3);
console.log(double(5)); // 10
console.log(triple(5)); // 15

// ===== 循环中的闭包陷阱与解决方案 =====
// 方案1：使用 let（推荐）
for (let i = 0; i < 3; i++) {
  setTimeout(() => console.log(i), 100); // 0, 1, 2
}

// 方案2：使用 IIFE + 闭包
for (var j = 0; j < 3; j++) {
  (function (captured) {
    setTimeout(() => console.log(captured), 100); // 0, 1, 2
  })(j);
}

// ===== 实际应用：防抖函数（debounce）=====
function debounce(fn, delay) {
  let timer = null;             // 通过闭包保持 timer 状态
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}
// 使用示例: searchInput.addEventListener('input', debounce(handleSearch, 300));`
    },

    "prototype": {
      diagram: `graph TD
  A[原型链 Prototype Chain] --> B[实例 instance]
  B -->|__proto__| C[构造函数.prototype]
  C -->|__proto__| D[Object.prototype]
  D -->|__proto__| E[null]
  F[关键概念] --> F1[prototype: 函数独有,构造实例的来源]
  F --> F2[__proto__: 所有对象都有,指向原型]
  F --> F3[constructor: 原型指向构造函数]
  G[ES6 class语法糖] --> G1[class 关键字]
  G --> G2[extends 继承]
  G --> G3[super 调用父类]
  H[继承模式] --> H1[原型链继承]
  H --> H2[构造函数继承]
  H --> H3[组合继承]
  H --> H4[寄生组合继承 最优]
  style A fill:#e8eaf6
  style F fill:#fff3e0
  style G fill:#e8f5e9`,
      explanation: `原型是 JavaScript 实现对象继承的基础机制。与 Java、C++ 等基于类的语言不同，JavaScript 使用原型链实现对象之间的属性共享和方法继承。理解原型是深入掌握 JavaScript 面向对象编程的关键。

每个 JavaScript 函数都有一个 prototype 属性，指向一个对象。当通过 new 调用这个函数作为构造函数时，创建的实例对象的内部属性 __proto__ 会指向构造函数的 prototype。当你在实例对象上访问一个属性时，JavaScript 引擎首先在对象自身查找，如果找不到，就沿着 __proto__ 链一层一层向上找，直到找到该属性或者到达原型链的顶端 null。这就是原型链查找机制——也是所有对象都拥有 toString()、hasOwnProperty() 等方法的原因，它们定义在 Object.prototype 上。

需要区分 prototype 和 __proto__：prototype 是函数才有的属性，它是构造函数创建出来的实例的模板；而 __proto__（在现代标准中推荐使用 Object.getPrototypeOf() 访问）是所有对象都有的内部引用，指向它的原型对象。constructor 属性则指向创建该对象的构造函数。

ES6 引入的 class 关键字本质上是原型继承的语法糖，让代码看起来更像传统的面向对象语言，但底层依然是原型链。不过 class 提供了更清晰的语法、强制使用 new、以及 extends 和 super 等便捷特性，在现代开发中推荐优先使用 class 来表达继承关系。`,
      codeExample: `// ===== 原型链基础 =====
function Person(name) {
  this.name = name;
}
Person.prototype.greet = function () {
  return \`你好，我是 \${this.name}\`;
};

const alice = new Person('Alice');
console.log(alice.greet());              // '你好，我是 Alice'
console.log(alice.__proto__ === Person.prototype); // true
console.log(Person.prototype.__proto__ === Object.prototype); // true
console.log(alice.toString());           // 来自 Object.prototype
console.log(alice.hasOwnProperty('name')); // true —— 自身属性
console.log(alice.hasOwnProperty('greet')); // false —— 原型上的方法

// ===== ES6 class（原型继承的语法糖）=====
class Animal {
  constructor(name) {
    this.name = name;
  }
  speak() {
    return \`\${this.name} 发出声音\`;
  }
}

class Dog extends Animal {
  constructor(name, breed) {
    super(name);          // 调用父类构造函数
    this.breed = breed;
  }
  speak() {
    return \`\${super.speak()} —— 汪汪！\`; // 调用父类方法
  }
}

const dog = new Dog('旺财', '金毛');
console.log(dog.speak());                  // '旺财 发出声音 —— 汪汪！'
console.log(dog instanceof Dog);           // true
console.log(dog instanceof Animal);        // true
console.log(dog instanceof Object);        // true —— 万物皆继承自 Object

// ===== 更灵活的创建方式：Object.create =====
const proto = {
  greet() {
    return \`Hi, \${this.name}\`;
  },
};
const bob = Object.create(proto); // 创建一个新对象，指定其原型
bob.name = 'Bob';
console.log(bob.greet()); // 'Hi, Bob'`
    },

    "async-basics": {
      diagram: `sequenceDiagram
  participant JS as JavaScript 引擎
  participant W as Web APIs / Node APIs
  participant Q as 任务队列 Task Queue
  JS->>W: setTimeout(callback, 1000)
  Note over JS: 继续执行后续同步代码
  JS->>JS: console.log('A')
  W->>Q: 1秒后, callback 进入任务队列
  JS->>JS: console.log('B')
  Note over JS: 调用栈清空
  Q->>JS: 回调函数进入调用栈
  JS->>JS: console.log('C')
  Note over JS,JS: 输出顺序: A → B → C`,
      explanation: `JavaScript 是单线程语言，同一时间只能做一件事。但这并不意味着 JavaScript 不能处理并发操作——浏览器或 Node.js 提供了非阻塞的 Web API（如 setTimeout、XMLHttpRequest、fetch 等），JavaScript 通过事件循环机制来协调这些异步操作。理解这一点是学习异步编程的第一步。

异步编程的核心思想是：对于耗时的操作（网络请求、文件读写、定时器等），不在主线程上等待结果，而是交给宿主环境（浏览器/Node.js）去处理，主线程继续执行后面的代码。当异步操作完成后，回调函数会被放入任务队列，等待主线程空闲时执行。

最早的异步处理方式是回调函数（Callback）。回调虽然简单直接，但连续多个异步操作会形成回调地狱（Callback Hell）——代码层层嵌套，难以阅读和维护，错误处理也非常分散。

常见的误区是将 setTimeout(fn, 0) 理解为立即执行。实际上它只是将 fn 在 0 毫秒后放入任务队列，但 fn 必须等待当前调用栈清空后才能执行——所以它真正的含义是尽快异步执行，常用于将代码推迟到下一个事件循环中执行，避免阻塞 UI 渲染。

理解同步和异步代码的执行顺序是面试和实际开发中的重点。一个简单的判断方法：所有同步代码先执行完毕，然后事件循环才会检查任务队列执行异步回调。这也是为什么即使 setTimeout 延迟设为 0，它也总是在同步代码之后执行的原因。`,
      codeExample: `// ===== 同步 vs 异步执行顺序 =====
console.log('1: 开始');

setTimeout(() => {
  console.log('2: setTimeout 回调');
}, 0); // 即使延迟为0，也是异步的

console.log('3: 结束');
// 输出顺序：1 → 3 → 2
// 原因：同步代码先全部执行完，事件循环才处理异步回调

// ===== 回调地狱示例（应避免的写法）=====
function getUser(id, callback) {
  setTimeout(() => {
    callback(null, { id, name: '小明' });
  }, 500);
}
function getOrders(userId, callback) {
  setTimeout(() => {
    callback(null, [{ id: 1, total: 100 }, { id: 2, total: 200 }]);
  }, 500);
}
function getOrderDetail(orderId, callback) {
  setTimeout(() => {
    callback(null, { id: orderId, items: ['物品A', '物品B'] });
  }, 500);
}

// 回调地狱：层层嵌套（应改用 Promise/async-await）
// getUser(1, (err, user) => {
//   getOrders(user.id, (err, orders) => {
//     getOrderDetail(orders[0].id, (err, detail) => {
//       // 越来越深的缩进...
//     });
//   });
// });

// ===== setInterval 和 clearInterval =====
let count = 0;
const intervalId = setInterval(() => {
  count++;
  console.log(\`第 \${count} 次执行\`);
  if (count >= 3) {
    clearInterval(intervalId); // 停止定时器
    console.log('定时器已清除');
  }
}, 500);

// ===== 常用异步场景 =====
// fetch API（返回 Promise，是异步编程的核心）
fetch('https://api.example.com/data')
  .then(response => response.json())
  .then(data => console.log('数据获取成功:', data))
  .catch(error => console.error('请求失败:', error));`
    },

    "promise": {
      diagram: `stateDiagram-v2
  [*] --> Pending: new Promise()
  Pending --> Fulfilled: resolve(value)
  Pending --> Rejected: reject(error)
  Fulfilled --> [*]: .then() / await
  Rejected --> [*]: .catch() / try-catch
  note right of Pending: 初始状态,进行中
  note right of Fulfilled: 成功,不可逆
  note right of Rejected: 失败,不可逆`,
      explanation: `Promise 是 ES6 引入的异步编程核心方案，专门用来解决回调地狱问题。一个 Promise 对象代表一个尚未完成但将来会完成的操作。它有三种状态：Pending（进行中）、Fulfilled（已成功）、Rejected（已失败），状态一旦改变就不可逆转——这就是 Promise 的承诺。

Promise 的核心是 .then() 方法，它接收两个可选的参数（成功回调和失败回调），并且返回一个新的 Promise，这使得链式调用成为可能。链中的每个 .then() 接收上一个 .then() 的返回值，可以是普通值也可以是新的 Promise——如果返回的是 Promise，后续的 .then() 会等待它完成。.catch() 用于捕获链中任意位置抛出的错误，建议始终在 Promise 链末端添加 .catch()。.finally() 无论成功还是失败都会执行，常用于清理资源。

Promise 还提供了静态方法处理并发场景：Promise.all() 等待所有 Promise 成功（一个失败即整体失败），适合并发请求多个独立资源；Promise.allSettled() 等待所有 Promise 完成无论成功失败，适合需要全部结果的场景；Promise.race() 返回第一个完成的 Promise，适合超时控制；Promise.any() 只要有任何一个成功就返回，适合多备份请求。

Async/Await 是 Promise 的语法糖，让异步代码看起来像同步代码。async 声明的函数自动返回 Promise；await 暂停函数执行直到 Promise 完成，且必须放在 async 函数内部。错误处理可以用传统的 try...catch 包裹。注意 await 会阻塞当前 async 函数的执行，多个互不依赖的请求应该用 Promise.all() 并发执行而非逐个 await。`,
      codeExample: `// ===== Promise 基础 =====
function delay(ms, value) {
  return new Promise((resolve, reject) => {
    if (ms < 0) {
      reject(new Error('延迟时间不能为负数'));
      return;
    }
    setTimeout(() => resolve(value), ms);
  });
}

delay(500, '完成')
  .then(result => {
    console.log(result);          // '完成'
    return delay(300, result + '!');
  })
  .then(result => console.log(result)) // '完成!'
  .catch(error => console.error('出错了:', error.message))
  .finally(() => console.log('无论成功失败都执行'));

// ===== Async/Await（Promise 语法糖）=====
async function fetchUserData(userId) {
  try {
    const user = await delay(300, { id: userId, name: '小明' });
    console.log('用户:', user);
    const orders = await delay(300, ['订单A', '订单B']);
    console.log('订单:', orders);
    return { user, orders };
  } catch (error) {
    console.error('获取数据失败:', error.message);
    throw error; // 重新抛出，让调用方也能处理
  }
}

// ===== 并发控制：Promise.all vs 逐个 await =====
// 不好：串行执行，总耗时 = t1 + t2 + t3
// const r1 = await delay(300, 'A');
// const r2 = await delay(300, 'B');
// const r3 = await delay(300, 'C');

// 好：并行执行，总耗时 = max(t1, t2, t3)
// (以下需要在 async 函数内才能用 await)
async function loadAll() {
  const [r1, r2, r3] = await Promise.all([
    delay(300, 'A'),
    delay(300, 'B'),
    delay(300, 'C'),
  ]);
  console.log(r1, r2, r3); // 'A' 'B' 'C'
}
loadAll();

// ===== Promise 静态方法对比 =====
// Promise.allSettled —— 等待全部完成，获取每个结果的状态
async function testAllSettled() {
  const results = await Promise.allSettled([
    Promise.resolve('成功'),
    Promise.reject('失败'),
  ]);
  console.log(results[0]); // { status: 'fulfilled', value: '成功' }
  console.log(results[1]); // { status: 'rejected', reason: '失败' }
}
testAllSettled();`
    },

    "es6-features": {
      diagram: `mindmap
  root((ES6+ 核心特性))
    变量与作用域
      let / const 块级作用域
      暂时性死区 TDZ
    函数增强
      箭头函数
      默认参数
      剩余参数 ...args
    模板与字符串
      模板字符串
      标签模板
    解构赋值
      数组解构 [a,b]
      对象解构 {a,b}
    展开运算符
      数组展开 ...arr
      对象展开 ...obj
    集合类型
      Map 键值对集合
      Set 唯一值集合
      WeakMap / WeakSet
    可选链与空值合并
      ?. 可选链
      ?? 空值合并
    新 API
      Array.from / find / includes
      Object.assign / entries
      String.startsWith / endsWith`,
      explanation: `ES6（ECMAScript 2015）是 JavaScript 历史上最大的一次语言升级，之后每年发布的 ES7-ES2024 也在持续增加实用特性。掌握这些现代语法不仅能大幅提升开发效率，也是阅读和编写现代框架代码（React、Vue 等）的基础。

箭头函数是使用频率最高的 ES6 特性之一。它不仅写法简洁，更重要的是不绑定自己的 this——this 取自定义时所在的上下文。这让它在回调和组件方法中非常方便，但也意味着它不能作为构造函数，也不能使用 call/apply/bind 改变 this。

解构赋值让从数组或对象中提取值变得极为优雅。数组解构按位置对应，对象解构按属性名对应，两者都支持默认值和嵌套解构。展开运算符（...）能轻松实现数组和对象的浅拷贝与合并。

模板字符串用反引号包裹，支持多行文本和嵌入表达式，比传统的 + 号拼接字符串清晰得多。Map 和 Set 是新的集合类型。Map 可以用任意类型作为键（而对象的键只能是字符串或 Symbol），且保持插入顺序。Set 存储唯一值，常用于去重。

可选链（?.）和空值合并运算符（??）是两个 ES2020 引入的实用特性：?. 可以在访问深层嵌套属性时安全地处理 null/undefined 而不会抛出错误；?? 专门用于区分 null/undefined 和其他 falsy 值（0、空字符串、false），避免了 || 的误判问题。`,
      codeExample: `// ===== 解构赋值 =====
// 数组解构
const [first, second, ...rest] = [10, 20, 30, 40, 50];
console.log(first);  // 10
console.log(second); // 20
console.log(rest);   // [30, 40, 50]

// 对象解构（带默认值和重命名）
const user = { name: '小明', age: 18 };
const { name: userName, age, role = '学生' } = user;
console.log(userName); // '小明' —— 重命名
console.log(age);     // 18
console.log(role);    // '学生' —— 默认值

// ===== 展开运算符 =====
const arr1 = [1, 2, 3];
const arr2 = [4, 5, 6];
const merged = [...arr1, ...arr2];          // [1,2,3,4,5,6]
const copy = [...arr1];                     // 浅拷贝

const obj1 = { a: 1, b: 2 };
const obj2 = { c: 3, b: 4 };
const mergedObj = { ...obj1, ...obj2 };     // { a:1, b:4, c:3 } —— 后者覆盖

// ===== 模板字符串 =====
const price = 19.9;
const msg = \`总价：￥\${price.toFixed(2)}\`; // '总价：￥19.90'

// ===== Map 和 Set =====
// Set：自动去重
const nums = [1, 2, 2, 3, 3, 3];
const unique = [...new Set(nums)];          // [1, 2, 3]

// Map：键可以是任意类型
const map = new Map();
const objKey = { id: 1 };
map.set(objKey, '关联数据');
map.set('string', '字符串键');
console.log(map.get(objKey));              // '关联数据'

// ===== 可选链 ?. 和空值合并 ?? =====
const student = { scores: { math: 95 } };
console.log(student?.scores?.english);      // undefined —— 不会报错
console.log(student?.address?.city ?? '未知'); // '未知'

const config = { timeout: 0 };
console.log(config.timeout || 1000);        // 1000 —— || 把0误判为falsy！错了
console.log(config.timeout ?? 1000);        // 0 —— ?? 正确，0不是null/undefined

// ===== 数组新方法 =====
const list = [5, 12, 8, 130, 44];
console.log(list.find(n => n > 10));        // 12 —— 第一个匹配
console.log(list.findIndex(n => n > 10));   // 1
console.log(list.includes(8));             // true
console.log(Array.from('hello'));          // ['h','e','l','l','o']`
    },

    "modules": {
      diagram: `graph LR
  A[模块化方案] --> B[ES Modules 浏览器/现代Node]
  A --> C[CommonJS Node.js传统]
  A --> D[AMD / UMD 历史方案]
  B --> B1[export 导出]
  B --> B2[import 导入]
  B --> B3[静态分析 Tree-Shaking]
  B1 --> B1a[命名导出 export const]
  B1 --> B1b[默认导出 export default]
  B2 --> B2a[命名导入 import { a }]
  B2 --> B2b[默认导入 import a]
  B2 --> B2c[动态导入 import()]
  C --> C1[module.exports =]
  C --> C2[require()]
  C --> C3[同步加载,无法Tree-Shaking]
  style B fill:#e8f5e9
  style C fill:#fff3e0
  style D fill:#f5f5f5`,
      explanation: `模块化是将大型程序拆分为独立、可复用的小块（模块）的工程化手段。每个模块有自己的作用域，变量和函数不会污染全局命名空间。JavaScript 经历了从无模块→社区方案→标准方案的演进。

CommonJS 是 Node.js 的默认模块系统，使用 require() 导入和 module.exports 导出。它是同步的（适合服务器端），运行时加载整个模块。由于是动态的，打包工具无法进行静态分析，难以实现 Tree-Shaking（去除未使用代码）。

ES Modules（ESM）是 ECMAScript 官方标准，现代浏览器和 Node.js（.mjs 或 type: module）都已原生支持。它使用 export 导出和 import 导入，最关键的优点是静态结构——模块的依赖关系在编译时就能确定，打包工具（Webpack、Vite、Rollup 等）可以进行 Tree-Shaking，只打包实际使用的代码，显著减小产物体积。

导出有命名导出和默认导出两种方式。一个模块可以有多个命名导出（export const/function/class），但只能有一个默认导出（export default）。命名导出需要知道确切的名称，导入时用花括号包裹；默认导出可以自由命名。通常建议优先使用命名导出，因为它支持更好的 IDE 自动补全和重构支持。

import() 是 ES2020 的动态导入方案，返回 Promise。它用于按需加载模块（如路由懒加载、条件加载），是实现代码分割（Code Splitting）的关键。与静态 import 不同，它可以在函数内部、条件语句中使用。`,
      codeExample: `// ===== ES Modules 规范示例 =====
// --- math.js ---
// export const PI = 3.14159;
// export function add(a, b) { return a + b; }
// export function multiply(a, b) { return a * b; }
// export default function square(x) { return x * x; }

// --- app.js ---
// 命名导入
// import square, { add, multiply } from './math.js';
// import * as MathUtils from './math.js';  // 命名空间导入

// ===== 动态导入（懒加载 / 代码分割）=====
// 模拟：点击按钮才加载模块，减少首屏加载体积
const button = document.querySelector('#loadModuleBtn');
button?.addEventListener('click', async () => {
  // 实际项目中这样使用：
  // const { default: ChartLib } = await import('./heavy-chart.js');
  // ChartLib.render(document.querySelector('#chart'));
  console.log('模块已按需加载！（此示例中未实际加载）');
});

// ===== 创建一个工具模块示例 =====
// 实际项目中这些会写在单独的文件里
const stringUtils = {
  capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  },
  truncate(str, maxLength) {
    return str.length > maxLength ? str.slice(0, maxLength) + '...' : str;
  },
};
// 导出（在模块文件中）:
// export { stringUtils };
// export default stringUtils;
console.log(stringUtils.capitalize('hello')); // 'Hello'
console.log(stringUtils.truncate('长文本内容123456', 6)); // '长文本内容...'

// ===== CommonJS vs ES Modules 对比 =====
// CommonJS（Node.js 传统方式）：
// const fs = require('fs');
// const { add } = require('./math');
// module.exports = { add, multiply };

// ES Modules（现代标准）：
// import fs from 'fs';
// import { add } from './math.js';
// export { add, multiply };

// ===== package.json 配置（Node.js 中启用 ESM）=====
// {
//   "type": "module",     // 或使用 .mjs 扩展名
//   "imports": {          // 路径别名（Node.js 18+）
//     "#utils/*": "./src/utils/*"
//   }
// }`
    },

    "event-loop": {
      diagram: `graph TD
  A[事件循环 Event Loop] --> B[调用栈 Call Stack]
  A --> C[任务队列 Task Queues]
  C --> C1[宏任务队列 Macrotask]
  C --> C2[微任务队列 Microtask]
  C1 --> C1a[setTimeout / setInterval]
  C1 --> C1b[I/O / script整体代码]
  C1 --> C1c[UI rendering 浏览器]
  C2 --> C2a[Promise.then/catch/finally]
  C2 --> C2b[queueMicrotask]
  C2 --> C2c[MutationObserver]
  A --> D[执行规则]
  D --> D1[1. 执行一个宏任务]
  D --> D2[2. 清空所有微任务]
  D --> D3[3. 可能需要渲染]
  D --> D4[4. 重复步骤1]
  style A fill:#ede7f6
  style C2 fill:#fce4ec
  style D fill:#e8f5e9`,
      explanation: `事件循环是 JavaScript 异步调度的核心机制。理解事件循环、宏任务和微任务的执行顺序，是区分初中级和高级 JavaScript 开发者的分水岭。

JavaScript 引擎本身只有调用栈（Call Stack）负责执行同步代码。当遇到异步操作时，引擎将其交给宿主环境（浏览器或 Node.js）的 Web API 处理。异步操作完成后，回调不会立即执行，而是被放入对应的任务队列中。事件循环不断检查调用栈是否为空，一旦为空就从任务队列中取出任务放入调用栈执行。

关键的区别在于两种任务队列：宏任务（Macrotask）和微任务（Microtask）。每个宏任务执行完毕后，事件循环会立即清空所有微任务队列（包括在这个过程中新产生的微任务），然后才执行下一个宏任务。这意味着微任务的优先级高于宏任务，且微任务是在同一个宏任务周期内同步清空的。

常见的宏任务包括：整体 script 代码、setTimeout、setInterval、I/O、UI 渲染。常见的微任务包括：Promise.then/catch/finally、queueMicrotask()、MutationObserver。async/await 中 await 后面的代码相当于 Promise.then 中的回调，也是微任务。

在浏览器中，UI 渲染通常在宏任务之间进行，但 requestAnimationFrame 和 requestIdleCallback 提供了更精细的渲染时机控制。理解事件循环对于性能优化和避免页面卡顿至关重要——长时间占用调用栈会阻塞用户交互和渲染。`,
      codeExample: `// ===== 经典面试题：执行顺序 =====
console.log('1'); // 同步代码

setTimeout(() => {
  console.log('2'); // 宏任务
}, 0);

Promise.resolve()
  .then(() => {
    console.log('3'); // 微任务
  });

console.log('4'); // 同步代码
// 输出顺序: 1 → 4 → 3 → 2

// ===== 深入：嵌套微任务 =====
console.log('start');

setTimeout(() => {
  console.log('宏任务1');
  Promise.resolve().then(() => console.log('微任务2'));
}, 0);

Promise.resolve()
  .then(() => {
    console.log('微任务1');
    return Promise.resolve();
  })
  .then(() => {
    console.log('微任务1-链');
  });

console.log('end');
// 输出: start → end → 微任务1 → 微任务1-链 → 宏任务1 → 微任务2
// 解释：第一个宏任务（script）结束后清空所有微任务（微任务1、微任务1-链）
//       第二个宏任务（setTimeout）结束后清空微任务（微任务2）

// ===== queueMicrotask API =====
queueMicrotask(() => console.log('微任务API'));
// 等价于 Promise.resolve().then(() => console.log('微任务'));

// ===== 实际应用：分割长任务避免卡顿 =====
function processLargeArray(items, batchSize = 1000) {
  return new Promise((resolve) => {
    let index = 0;
    function processBatch() {
      const end = Math.min(index + batchSize, items.length);
      for (let i = index; i < end; i++) {
        items[i] = items[i] * 2; // 处理每个元素
      }
      index = end;
      if (index < items.length) {
        // 用 setTimeout 将后续处理放到下一个宏任务，
        // 给浏览器喘息的机会，避免页面卡死
        setTimeout(processBatch, 0);
      } else {
        resolve(items);
      }
    }
    processBatch();
  });
}
// 使用：处理50万条数据不会阻塞UI
// processLargeArray(new Array(500000).fill(1)).then(result => console.log('完成'));`
    },

    "v8-engine": {
      diagram: `graph TD
  A[V8 引擎工作流程] --> B[解析 Parser]
  B --> C[AST 抽象语法树]
  C --> D[解释器 Ignition]
  D --> E[字节码 Bytecode]
  D --> F[反馈收集 Feedback]
  F --> G[优化编译器 TurboFan]
  G --> H[优化后的机器码]
  H --> I[去优化 Deoptimization]
  I --> D
  J[内存管理] --> K[堆 Heap]
  K --> K1[新生代 Scavenge]
  K --> K2[老生代 Mark-Sweep]
  L[隐藏类 Hidden Classes] --> L1[相同属性顺序 → 共享隐藏类]
  L --> L2[动态添加属性 → 新建隐藏类]
  M[内联缓存 Inline Cache] --> M1[缓存属性访问偏移量]
  M --> M2[单态/多态/超态]
  style A fill:#ede7f6
  style J fill:#e8f5e9
  style L fill:#fff3e0
  style M fill:#fff3e0`,
      explanation: `V8 是 Google 开发的高性能 JavaScript 引擎，驱动着 Chrome 浏览器和 Node.js。理解 V8 的工作原理有助于写出对引擎友好、执行效率更高的代码。

V8 采用即时编译（JIT, Just-In-Time Compilation），混合使用解释器和优化编译器。当 JavaScript 代码开始执行时，V8 的解析器先将源码转为 AST，然后解释器 Ignition 将 AST 编译为字节码并立即执行。Ignition 在解释执行的同时收集运行时的类型反馈信息（如函数参数通常是什么类型）。当某个函数被频繁调用（称为热点代码），TurboFan 优化编译器利用收集到的类型信息将其编译为高度优化的机器码。但如果后续调用中类型发生了变化，TurboFan 必须去优化（Deoptimization），退回到字节码执行——这是一个昂贵的操作。

隐藏类（Hidden Classes，也叫 Map）是 V8 重要的优化手段。当创建对象时，V8 为对象的属性布局创建隐藏类。如果多个对象以相同的顺序定义相同的属性，它们共享同一个隐藏类，属性访问可以通过固定的偏移量快速完成。但如果动态添加属性或改变属性类型，V8 需要创建新的隐藏类。

内联缓存（Inline Caching）优化属性访问：V8 缓存了对象属性的内存偏移量，下次访问相同隐藏类的相同属性时直接用缓存的偏移量。V8 用「态」来描述缓存情况：单态（1种隐藏类，最快）、多态（2-4种，较慢）、超态（超过4种，最慢）。

垃圾回收方面，V8 使用分代回收：新生代（短期对象）使用 Scavenge 算法快速复制存活对象，老生代（长期对象）使用 Mark-Sweep 和 Mark-Compact 算法。了解这点有助于避免内存泄漏——意外被全局变量或闭包引用的对象会一直存活在老生代中。`,
      codeExample: `// ===== 对 V8 友好的代码技巧 =====

// 1. 保持对象属性顺序一致（共享隐藏类）
// 好：相同顺序
function createUser(name, age) {
  return { name, age };     // 相同隐藏类
}
const u1 = createUser('Alice', 25);
const u2 = createUser('Bob', 30);
// u1 和 u2 共享隐藏类，属性访问快

// 差：不同顺序会生成不同隐藏类
function createUserReversed(name, age) {
  const obj = {};
  obj.age = age;            // 先赋值 age
  obj.name = name;          // 后赋值 name
  return obj;               // 隐藏类与上面不同！
}

// 2. 在构造函数中声明所有属性（避免动态添加）
class Point {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.z = undefined; // 预先声明，避免后续添加创建新隐藏类
  }
  setZ(z) { this.z = z; }
}

// 3. 保持函数参数类型一致（维持单态调用）
function add(a, b) {
  return a + b;
}
add(1, 2);      // 数字+数字 → 单态，TurboFan 会优化
add(3, 4);      // 依然是数字+数字，保持单态
// add('5', '6'); // 字符串+字符串 → 变成多态，可能触发去优化

// 4. 避免 delete 操作（破坏隐藏类）
const obj = { a: 1, b: 2 };
// delete obj.a;  // 差：改变隐藏类结构
obj.a = null;     // 好：设为 null，保持隐藏类不变

// 5. 数组保持元素类型一致
const arr = [1, 2, 3, 4];         // PACKED_SMI_ELEMENTS（最高效）
// arr.push(1.5);                 // 变成 PACKED_DOUBLE_ELEMENTS（稍慢）
// arr.push('hello');             // 变成 PACKED_ELEMENTS（更慢）
// arr[100] = 1;                 // 变成 HOLEY_ELEMENTS（更慢）
console.log(arr);`
    },

    "performance": {
      diagram: `graph TD
  A[JS 性能优化] --> B[加载优化]
  A --> C[运行时优化]
  A --> D[渲染优化]
  A --> E[内存优化]
  B --> B1[代码分割 Code Splitting]
  B --> B2[懒加载 Lazy Load]
  B --> B3[Tree Shaking]
  C --> C1[避免不必要的计算]
  C --> C2[防抖/节流]
  C --> C3[Web Worker 并行]
  C --> C4[Memoization 缓存]
  D --> D1[减少重排 Reflow]
  D --> D2[虚拟列表 Virtual Scroll]
  D --> D3[requestAnimationFrame]
  D --> D4[DocumentFragment 批处理]
  E --> E1[避免内存泄漏]
  E --> E2[WeakMap/WeakSet]
  E --> E3[及时清理引用]
  style A fill:#ede7f6
  style B fill:#e8f5e9
  style C fill:#e8f5e9
  style D fill:#fff3e0
  style E fill:#fce4ec`,
      explanation: `前端性能优化是一个系统性的工程，涵盖从资源加载到运行时执行的各个环节。好的性能不仅提升用户体验，也影响 SEO 排名和转化率。

加载优化聚焦于让页面尽可能快地呈现给用户。代码分割（Code Splitting）将应用按路由或功能拆分为多个小块，按需加载，是单页应用性能优化的基石。Tree Shaking 通过静态分析去除未使用的代码。图片懒加载和组件懒加载可以减少首屏请求数量。合理的资源预加载（preload/prefetch）和 HTTP 缓存策略也对加载速度有显著影响。

运行时优化关注代码执行的效率。防抖（debounce）和节流（throttle）是处理高频事件的核心工具——防抖等待操作停止后执行，适合搜索输入；节流固定时间间隔执行，适合滚动处理。Memoization 将函数计算结果缓存起来，避免相同输入下的重复计算。Web Worker 可以将 CPU 密集型计算移到独立线程，不阻塞 UI 交互。

渲染优化是前端性能最直接可感的层面。尽量减少重排（Reflow）和重绘（Repaint）：批量修改样式时使用 cssText 或切换 class，避免逐个修改；读写分离以避免强制同步布局（Layout Thrashing）；使用 transform 和 opacity 做动画，它们只触发合成（Composite）而不触发重排。

内存优化常常被忽视但非常重要。常见的内存泄漏来源包括：未清除的定时器、脱离 DOM 但仍被引用的元素、闭包中的意外引用。WeakMap 和 WeakSet 持有的引用是弱引用，不会阻止垃圾回收，非常适合缓存场景。Chrome DevTools 的 Performance 和 Memory 面板是定位性能瓶颈的利器。`,
      codeExample: `// ===== 防抖 Debounce（搜索输入）=====
function debounce(fn, delay = 300) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}
// 使用：用户停止输入 300ms 后才执行搜索
// searchInput.addEventListener('input', debounce(handleSearch, 300));

// ===== 节流 Throttle（滚动处理）=====
function throttle(fn, interval = 200) {
  let lastTime = 0;
  return function (...args) {
    const now = Date.now();
    if (now - lastTime >= interval) {
      lastTime = now;
      fn.apply(this, args);
    }
  };
}
// 使用：每 200ms 最多执行一次
// window.addEventListener('scroll', throttle(handleScroll, 200));

// ===== Memoization 缓存计算结果 =====
function memoize(fn) {
  const cache = new Map();
  return function (...args) {
    const key = JSON.stringify(args);
    if (cache.has(key)) {
      return cache.get(key); // 命中缓存，避免重复计算
    }
    const result = fn.apply(this, args);
    cache.set(key, result);
    return result;
  };
}

// 斐波那契（不带缓存 vs 带缓存）
function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2); // O(2^n) —— 极慢
}
const fastFib = memoize(function fib(n) {
  if (n <= 1) return n;
  return fastFib(n - 1) + fastFib(n - 2); // O(n) —— 因为有缓存
});

console.time('无缓存');
fibonacci(35);
console.timeEnd('无缓存');   // ~100ms+
console.time('有缓存');
fastFib(35);
console.timeEnd('有缓存');  // ~0.1ms

// ===== 性能测量 =====
const start = performance.now(); // 比 Date.now() 精度更高
// ... 执行操作 ...
const end = performance.now();
console.log(\`耗时: \${(end - start).toFixed(2)}ms\`);

// ===== Web Worker 示例（CPU 密集型不阻塞 UI）=====
// 主线程 main.js:
// const worker = new Worker('./heavy-worker.js');
// worker.postMessage({ data: largeArray });
// worker.onmessage = (e) => console.log('结果:', e.data);

// Worker 线程 heavy-worker.js:
// self.onmessage = (e) => {
//   const result = e.data.data.map(x => expensiveOperation(x));
//   self.postMessage(result);
// };`
    },

    "design-patterns": {
      diagram: `graph TD
  A[JS 常用设计模式] --> B[创建型]
  A --> C[结构型]
  A --> D[行为型]
  A --> E[架构型]
  B --> B1[单例 Singleton]
  B --> B2[工厂 Factory]
  B --> B3[建造者 Builder]
  C --> C1[装饰器 Decorator]
  C --> C2[代理 Proxy]
  C --> C3[适配器 Adapter]
  D --> D1[观察者 Observer]
  D --> D2[策略 Strategy]
  D --> D3[命令 Command]
  E --> E1[模块模式 Module]
  E --> E2[MVVM / Flux]
  style A fill:#ede7f6
  style B fill:#e8f5e9
  style C fill:#fff3e0
  style D fill:#e3f2fd
  style E fill:#fce4ec`,
      explanation: `设计模式是软件开发中反复出现的问题的经典解决方案。它们不是现成的代码库，而是经过验证的设计思想模板。在 JavaScript 中，由于语言的动态特性和函数式编程能力，一些经典设计模式的实现方式与 Java/C++ 等语言有显著差异。

单例模式确保一个类只有一个实例，并提供全局访问点。在 JavaScript 中，最简单的实现是 ES Module 的默认导出——因为模块本身只会被加载和执行一次。工厂模式将对象创建的细节封装起来，让调用方不需要知道具体类型。装饰器模式在 ES7 中以 @decorator 语法正式引入，但在 JavaScript 中更常用高阶函数来包装和增强已有函数。

观察者模式（也称发布-订阅模式）是 JavaScript 中应用最广泛的模式之一。浏览器的 addEventListener 就是观察者模式的体现；React 的状态更新机制本质上也是观察者；Vue 的响应式系统基于 Proxy 实现了数据变化到 UI 更新的观察。事件总线（Event Bus）是这个模式的经典变体。

策略模式通过定义一系列可互换的算法，让它们可以互相替换而不影响使用它们的客户端。这在表单校验、价格计算、排序算法选择等场景非常实用。策略模式体现了「多用组合，少用继承」的原则。

不要为了使用模式而使用模式。设计模式是解决特定问题的工具，过度使用会增加不必要的复杂性。在 React 生态中，很多传统模式已经被 Hooks 所取代——自定义 Hook 封装了状态逻辑的复用。`,
      codeExample: `// ===== 1. 单例模式 =====
const ConfigManager = (function () {
  let instance;
  function createInstance() {
    return {
      config: { apiUrl: 'https://api.example.com', timeout: 5000 },
      get(key) { return this.config[key]; },
      set(key, value) { this.config[key] = value; },
    };
  }
  return {
    getInstance() {
      if (!instance) instance = createInstance();
      return instance;
    },
  };
})();
const config1 = ConfigManager.getInstance();
const config2 = ConfigManager.getInstance();
console.log(config1 === config2); // true —— 同一个实例

// ===== 2. 观察者模式（发布-订阅）=====
class EventBus {
  constructor() { this.events = {}; }
  on(event, callback) {
    (this.events[event] ||= []).push(callback);
  }
  emit(event, ...args) {
    this.events[event]?.forEach(cb => cb(...args));
  }
  off(event, callback) {
    this.events[event] = this.events[event]?.filter(cb => cb !== callback);
  }
}
const bus = new EventBus();
bus.on('userLogin', (name) => console.log(\`欢迎回来，\${name}！\`));
bus.emit('userLogin', '小明'); // '欢迎回来，小明！'

// ===== 3. 策略模式 =====
const discountStrategies = {
  normal(price) { return price; },
  vip(price) { return price * 0.8; },
  superVip(price) { return price * 0.6; },
  newYear(price) { return price * 0.5 - 10; },
};
function calculatePrice(price, strategy) {
  const calc = discountStrategies[strategy] || discountStrategies.normal;
  return calc(price);
}
console.log(calculatePrice(100, 'vip'));      // 80
console.log(calculatePrice(100, 'superVip')); // 60
console.log(calculatePrice(100, 'newYear'));  // 40

// ===== 4. 装饰器模式（高阶函数实现）=====
function withLogging(fn) {
  return function (...args) {
    console.log(\`调用 \${fn.name}，参数:\`, args);
    const result = fn.apply(this, args);
    console.log(\`返回:\`, result);
    return result;
  };
}
function withTiming(fn) {
  return function (...args) {
    const start = performance.now();
    const result = fn.apply(this, args);
    console.log(\`耗时 \${(performance.now() - start).toFixed(2)}ms\`);
    return result;
  };
}
function multiply(a, b) { return a * b; }
const enhanced = withTiming(withLogging(multiply));
enhanced(3, 7); // 输出日志和耗时，返回 21

// ===== 5. 工厂模式 =====
function createNotification(type) {
  const types = {
    success: { icon: 'V', color: 'green', title: '成功' },
    error: { icon: 'X', color: 'red', title: '错误' },
    warning: { icon: '!', color: 'yellow', title: '警告' },
  };
  const config = types[type] || types.success;
  return {
    ...config,
    time: Date.now(),
    show() { console.log(this.icon, this.title); },
  };
}
createNotification('success').show(); // V 成功`
    },

    "typescript": {
      diagram: `graph TD
  A[TypeScript 类型系统] --> B[基础类型]
  A --> C[高级类型]
  A --> D[类型操作]
  A --> E[工程能力]
  B --> B1[string number boolean]
  B --> B2[array tuple enum]
  B --> B3[any unknown never void]
  C --> C1[泛型 Generics]
  C --> C2[条件类型 Conditional]
  C --> C3[映射类型 Mapped]
  C --> C4[模板字面量类型]
  D --> D1[类型守卫 Type Guards]
  D --> D2[类型断言 as / !]
  D --> D3[typeof / keyof / in]
  E --> E1[接口 interface]
  E --> E2[类型别名 type]
  E --> E3[工具类型 Utility]
  E --> E4[声明文件 .d.ts]
  style A fill:#e3f2fd
  style C fill:#e8f5e9
  style D fill:#fff3e0
  style E fill:#fce4ec`,
      explanation: `TypeScript 是 JavaScript 的超集，在 JS 之上添加了静态类型系统。它的核心价值不是让代码更复杂，而是通过在编译阶段捕获类型错误，大幅减少运行时 bug，同时提供一流的 IDE 支持——自动补全、重构、跳转定义等。对于大型项目和团队协作，TypeScript 几乎已经成为标配。

泛型是 TypeScript 类型系统中最强大的特性之一。它允许你编写在定义时不确定具体类型的组件，由调用方在使用时指定类型。比如一个通用的数组筛选函数 filterArray<T>(arr: T[], predicate: (item: T) => boolean): T[]，无论传入什么类型的数组，返回的数组类型都能被正确推断。泛型约束（extends）可以限制类型参数必须满足某些条件。

条件类型（T extends U ? X : Y）让类型定义可以根据条件分支，这是实现复杂类型推断和工具类型的基础。映射类型（Mapped Types）通过遍历联合类型来批量创建对象类型，比如将所有属性变为可选的 Partial<T>、变为只读的 Readonly<T>。模板字面量类型（TS 4.1+）允许在类型层面拼接字符串。

TypeScript 内置了大量工具类型：Partial<T>、Required<T>、Pick<T, K>、Omit<T, K>、Record<K, V>、Exclude<T, U>、Extract<T, U>、NonNullable<T>、ReturnType<T> 等。需要记住的是，TypeScript 的类型只在编译时存在，运行时会被完全擦除，不会产生任何运行时开销。类型守卫可以收窄类型范围，interface 支持声明合并，type 支持联合与映射类型，两者各有擅长。`,
      codeExample: `// ===== 基础类型使用 =====
interface User {
  id: number;
  name: string;
  email?: string;           // 可选属性
  readonly createdAt: Date; // 只读属性
}

function createUser(data: Omit<User, 'id' | 'createdAt'>): User {
  return {
    id: Math.random(),
    ...data,
    createdAt: new Date(),
  };
}
const user = createUser({ name: '小明' });
// user.createdAt = new Date(); // ❌ 编译错误：只读属性

// ===== 泛型：类型安全的通用函数 =====
function first<T>(arr: T[]): T | undefined {
  return arr[0];
}
const a1 = first([1, 2, 3]);        // number | undefined（自动推断）
const a2 = first(['a', 'b', 'c']);  // string | undefined

// 泛型约束
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}
const userName = getProperty(user, 'name'); // ✅ 类型安全
// getProperty(user, 'xyz');                // ❌ 编译错误

// ===== 条件类型与 infer =====
type IsArray<T> = T extends any[] ? true : false;
type A = IsArray<string[]>; // true
type B = IsArray<number>;   // false

// 提取函数返回类型
type MyReturnType<T> = T extends (...args: any[]) => infer R ? R : never;
type Result = MyReturnType<() => string>; // string

// ===== 类型守卫（Type Guard）=====
interface Cat { meow(): void; }
interface Dog { bark(): void; }
type Animal = Cat | Dog;

function isDog(animal: Animal): animal is Dog {
  return 'bark' in animal;
}

function handleAnimal(animal: Animal) {
  if (isDog(animal)) {
    animal.bark(); // 类型已收窄为 Dog
  } else {
    animal.meow(); // 类型已收窄为 Cat
  }
}

// ===== 模板字面量类型 =====
type EventName = 'click' | 'focus' | 'blur';
type HandlerName = \`on\${Capitalize<EventName>}\`;
// 'onClick' | 'onFocus' | 'onBlur'

// ===== 实用工具类型组合 =====
type UserUpdateData = Partial<Pick<User, 'name' | 'email'>>;
// { name?: string; email?: string }

type UserSummary = Pick<User, 'id' | 'name'>;
// { id: number; name: string }

// ===== 声明文件示例 (.d.ts) =====
// declare module '*.svg' {
//   const content: string;
//   export default content;
// }`
    }
  }
};

// 写入 JSON，Node.js 自动处理所有转义
const outputPath = path.join(__dirname, '..', 'data', 'knowledge-node-content.json');
fs.writeFileSync(outputPath, JSON.stringify(content, null, 2), 'utf-8');
console.log(`Written to: ${outputPath}`);
console.log(`Nodes: ${Object.keys(content.nodes).length}`);
