// 从 GoatCounter 拉各国家/地区的访问量，写到 src/data/visitors.json，供 /visitors/ 页面画地图。
// 需要环境变量 GOATCOUNTER_TOKEN（GoatCounter 后台 → API 生成，只勾 Read statistics）。
// 没有 token 或请求失败都不报错退出，只是地图页显示“暂无数据”，不影响发布。
import fs from 'node:fs';

const token = process.env.GOATCOUNTER_TOKEN;
const code = /goatcounter:\s*\{[^}]*?code:\s*'([^']*)'/s.exec(fs.readFileSync('src/site.config.ts', 'utf8'))?.[1];
const out = 'src/data/visitors.json';
if (!token || !code) { console.log('::notice::visitors: no GOATCOUNTER_TOKEN, skipped'); process.exit(0); }

const base = `https://${code}.goatcounter.com/api/v0/stats/locations`;
const start = '2020-01-01T00:00:00Z';
const end = new Date().toISOString().slice(0, 13) + ':00:00Z';
try {
  const rows = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const r = await fetch(`${base}?start=${start}&end=${end}&limit=100&offset=${offset}`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
    const d = await r.json();
    rows.push(...(d.stats || []));
    if (!d.more) break;
    await new Promise((s) => setTimeout(s, 400));
  }
  const countries = {};
  let unknown = 0;
  for (const s of rows) {
    const id = String(s.id || '').toUpperCase();
    if (/^[A-Z]{2}$/.test(id)) countries[id] = (countries[id] || 0) + (s.count || 0);
    else unknown += s.count || 0;
  }
  fs.mkdirSync('src/data', { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ updated: new Date().toISOString(), countries, unknown }, null, 1));
  console.log(`::notice::visitors: ${Object.keys(countries).length} countries/regions`);
  if (!Object.keys(countries).length) console.log('::notice::visitors: rows = ' + rows.length + ' sample = ' + JSON.stringify(rows.slice(0, 3)));
} catch (e) {
  console.log('::warning::visitors: fetch failed — ' + String(e.message).replace(/\s+/g, ' '));
}
