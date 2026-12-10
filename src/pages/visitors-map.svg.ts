/** 页脚的小访客地图。作为图片引用，所以颜色写死（半透明，深浅背景都能看）。 */
import { shapes, level, W, H } from '../lib/visitors';
export const GET = () => {
  const off = shapes.filter((s) => !s.n).map((s) => s.d).join('');
  const on = shapes.filter((s) => s.n).map((s) => `<path d="${s.d}" fill-opacity="${(level(s.n) / 100).toFixed(2)}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><path d="${off}" fill="#9ca3af" fill-opacity=".38"/><g fill="#2f5fe0">${on}</g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
};
