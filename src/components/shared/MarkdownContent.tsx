"use client";

import { cn } from "@/lib/utils";

/**
 * 简易 Markdown 内容渲染组件。
 *
 * 替代之前散落在各组件中的 6 个 replace 链式正则。
 * 支持的语法：标题(#)、粗体(**)、行内代码(`)、代码块(```)、列表(-)、段落
 *
 * 用法：
 *   <MarkdownContent text={resourceContent.markdown} />
 */
interface MarkdownContentProps {
  text: string;
  className?: string;
}

export function MarkdownContent({ text, className }: MarkdownContentProps) {
  const html = renderMarkdown(text);
  return (
    <div
      className={cn("prose prose-sm max-w-none dark:prose-invert", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function renderMarkdown(text: string): string {
  // 转义 HTML 防止 XSS（先处理代码块，再处理内联）
  const escaped = escapeHtml(text);

  // 1. 代码块：```lang\n...\n```
  let html = escaped.replace(
    /```(\w*)\n([\s\S]*?)```/g,
    (_m, _lang: string, code: string) =>
      `<pre class="bg-slate-900 text-slate-100 dark:bg-slate-800 dark:text-slate-200 p-4 rounded-lg overflow-x-auto my-3 text-sm"><code>${code.trim()}</code></pre>`,
  );

  // 2. 行内代码：`...`（不在 pre 内的 backtick）
  html = html.replace(
    /(?<!<pre[^>]*>[\s\S]*?)`([^`]+)`(?![\s\S]*?<\/pre>)/g,
    '<code class="bg-muted px-1.5 py-0.5 rounded text-sm font-mono text-indigo-600 dark:text-indigo-400">$1</code>',
  );

  // 3. 标题
  html = html
    .replace(/^#### (.+)$/gm, '<h4 class="text-base font-heading font-semibold mt-4 mb-2">$1</h4>')
    .replace(/^### (.+)$/gm, '<h3 class="text-lg font-heading font-semibold mt-6 mb-2">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-xl font-heading font-bold mt-8 mb-3">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-2xl font-heading font-bold mt-8 mb-4">$1</h1>');

  // 4. 粗体 **...**
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>');

  // 5. 无序列表项（注意：用正则逐行匹配不可靠，这里做近似处理）
  html = html.replace(/^- (.+)$/gm, '<li class="ml-4 list-disc my-1">$1</li>');
  html = html.replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4 list-decimal my-1">$2</li>');

  // 6. 将连续的 <li> 包裹在 <ul> 中
  html = html.replace(
    /((?:<li class="ml-4 list-disc my-1">.*?<\/li>\n?)+)/g,
    '<ul class="my-2 pl-2">$1</ul>',
  );

  // 7. 水平线
  html = html.replace(/^---$/gm, '<hr class="my-4 border-border" />');

  // 8. 段落：用双换行分割（不在 block 标签中的文本）
  const paragraphs = html.split(/\n\n+/);
  html = paragraphs
    .map((p) => {
      const trimmed = p.trim();
      if (!trimmed) return "";
      // 已经是 block 标签的内容不包裹 <p>
      if (/^<(h[1-4]|pre|ul|ol|li|hr|table|blockquote|div)/.test(trimmed)) {
        return trimmed;
      }
      // 单换行转 <br>
      const withBreaks = trimmed.replace(/\n/g, "<br/>");
      return `<p class="my-2 leading-relaxed">${withBreaks}</p>`;
    })
    .join("\n");

  return html;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
