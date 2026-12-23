// Gera todas as texturas e ícones e salva em src/assets/prontos. Rode com `npm run assar` depois de mexer em textura ou comida.
// Precisa do servidor (npm run dev; outra porta: PORTA=5199). Apaga só os .webp que não são mais usados.
import { createRequire } from 'module'; import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('../src/assets/prontos/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 240 } }); p.on('pageerror', e => console.log('ERRO', e.stack?.slice(0, 400)));
if (!process.env.SO_LEVES) await p.goto(`http://localhost:${process.env.PORTA ?? 5173}/?assar&q=0&dpr=1`); if (!process.env.SO_LEVES) await p.waitForSelector('#cards button:not([disabled])', { state: 'attached', timeout: 110000 });
const all = process.env.SO_LEVES ? null : await p.evaluate(async () => { const out = []; for (const [k, u] of window.assar()) { if (u.startsWith('data:image/webp')) { out.push([k, u]); continue; } const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); out.push([k, c.toDataURL('image/webp', .9)]); } return out; });
const keep = new Set(); let total = 0; if (all) {
for (const [k, u] of all) { const f = k.replace(/[^\w-]/g, '_') + '.webp', d = Buffer.from(u.split(',')[1], 'base64'); if (keep.has(f)) console.log('ATENÇÃO, nome repetido:', f); keep.add(f); total += d.length; writeFileSync(dir + f, d); }
for (const f of readdirSync(dir)) if (f.endsWith('.webp') && !keep.has(f)) unlinkSync(dir + f);
console.log(all.length, 'imagens,', (total / 1024).toFixed(0), 'KB'); }
// Versões reduzidas para o celular: cor até 512, relevo até 256. Só das que são maiores que isso. SO_LEVES=1 refaz só elas.
await p.goto('about:blank'); // fora do servidor: ele recarrega a página quando os arquivos mudam
const mini = dir + 'leve/'; mkdirSync(mini, { recursive: true }); for (const f of readdirSync(mini)) unlinkSync(mini + f); let n = 0, kb = 0;
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.webp') || f.startsWith('icone')) continue; const u = await p.evaluate(async ([u, max, q]) => { const i = new Image(); i.src = u; await i.decode(); const k = max / Math.max(i.width, i.height); if (k >= 1) return; const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q); }, ['data:image/webp;base64,' + readFileSync(dir + f).toString('base64'), f[0] === 'n' ? 256 : 512, f[0] === 'n' ? .92 : .86]);
  if (u) { const d = Buffer.from(u.split(',')[1], 'base64'); writeFileSync(mini + f, d); n++; kb += d.length / 1024; }
}
await b.close(); console.log(n, 'reduzidas para celular,', kb.toFixed(0), 'KB');
