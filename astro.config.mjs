import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkCallout from './src/lib/remark-callout.mjs';
import remarkBreaks from './src/lib/remark-breaks.mjs';
import rehypeTableWrap from './src/lib/rehype-table-wrap.mjs';

// 发布地址：https://huisun.top/Resource/
export default defineConfig({
  site: 'https://huisun.top',
  base: '/Resource',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, remarkCallout, remarkBreaks],
      rehypePlugins: [rehypeKatex, rehypeTableWrap],
    }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
    },
  },
});
