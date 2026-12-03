/**
 * 把 node_modules 里的 KaTeX 脚本原样发布到 /vendor/katex.js。
 * 文章里的公式在构建时已排好版，这个脚本只在浏览器里按需加载，
 * 用来排批注和 AI 回答里的公式（见 components/Markdown.astro）。
 * 从 node_modules 读，版本就和页面用的 katex.min.css 一致。
 */
import fs from 'node:fs';
import path from 'node:path';

export const GET = () =>
  new Response(fs.readFileSync(path.join(process.cwd(), 'node_modules/katex/dist/katex.min.js')), {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
  });
