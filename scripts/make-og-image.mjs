#!/usr/bin/env node
/**
 * 生成分享预览图 public/og.png（1200×630，链接发到聊天软件、社交网站时显示的那张图）。
 * 改了下面的文字后运行：node scripts/make-og-image.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const TITLE = 'Resources';
const AUTHOR = 'Sun Hui';
const LINES = ['Industry tech reports and paper notes', 'on LLMs — Qwen, DeepSeek, RL, RSI'];
const ADDRESS = 'huisun.top/Resource';

const font = `font-family="Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif"`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8effe"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <rect x="0" y="0" width="14" height="630" fill="#1e40af"/>
  <text x="90" y="150" ${font} font-size="36" font-weight="600" fill="#4b5563">${AUTHOR} <tspan fill="#9ca3af" font-weight="400">/</tspan></text>
  <text x="86" y="290" ${font} font-size="128" font-weight="700" letter-spacing="-3" fill="#1e40af">${TITLE}</text>
  ${LINES.map((l, i) => `<text x="90" y="${390 + i * 56}" ${font} font-size="40" fill="#1f2937">${l}</text>`).join('\n  ')}
  <text x="90" y="560" ${font} font-size="30" font-weight="500" fill="#6b7280">${ADDRESS}</text>
</svg>`;

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/og.png');
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log(`已生成 ${out}`);
