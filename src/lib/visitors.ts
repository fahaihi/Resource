/** 访客地图的数据和形状，页脚小地图（/visitors-map.svg）用。 */
import fs from 'node:fs';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import iso from 'i18n-iso-countries';

const file = 'src/data/visitors.json';
export const data: { updated?: string; countries: Record<string, number> } =
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { countries: {} };
export const counts = data.countries;
export const total = Object.values(counts).reduce((a, b) => a + b, 0);

// 地图上港澳台与中国大陆同色（按合计着色）；列表里分开列出
const CN = ['CN', 'HK', 'MO', 'TW'];
const cnTotal = CN.reduce((a, c) => a + (counts[c] || 0), 0);
const mapCount = (c: string) => (CN.includes(c) ? cnTotal : counts[c] || 0);

const en = new Intl.DisplayNames(['en'], { type: 'region' });
const zh = new Intl.DisplayNames(['zh-Hans'], { type: 'region' });
const special: Record<string, { en: string; zh: string }> = {
  HK: { en: 'Hong Kong, China', zh: '中国香港' },
  MO: { en: 'Macao, China', zh: '中国澳门' },
  TW: { en: 'Taiwan, China', zh: '中国台湾' },
};
export const name = (c: string) => {
  if (special[c]) return special[c];
  try { return { en: en.of(c) || c, zh: zh.of(c) || c }; } catch { return { en: c, zh: c }; }
};

export const max = Math.max(1, ...Object.keys(counts).map(mapCount));
/** 对数分档，0–100：访问量差几个数量级时，少的国家也看得出颜色 */
export const level = (n: number) => (n <= 0 ? 0 : Math.round(18 + 82 * (Math.log(n + 1) / Math.log(max + 1))));

export const W = 960, H = 480;
const land = (feature(world as any, (world as any).objects.countries) as any).features.filter((f: any) => f.id !== '010');
const path = geoPath(geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: land } as any)).digits(1);
export const shapes: { d: string; n: number; nm: { en: string; zh: string } }[] = land.map((f: any) => {
  const code = iso.numericToAlpha2(String(f.id)) || '';
  const n = code ? mapCount(code) : 0;
  const nm = code ? name(CN.includes(code) ? 'CN' : code) : { en: f.properties?.name || '', zh: f.properties?.name || '' };
  return { d: path(f), n, nm };
}).filter((s: any) => s.d);
