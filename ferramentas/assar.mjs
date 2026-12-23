// Gera todas as texturas e ícones e salva em src/assets/prontos. Rode com `npm run assar` depois de mexer em textura ou comida.
// Precisa do servidor (npm run dev; outra porta: PORTA=5199). Apaga só os .webp que não são mais usados.
import { createRequire } from 'module'; import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('../src/assets/prontos/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 240 } }); p.on('pageerror', e => console.log('ERRO', e.stack?.slice(0, 400)));
await p.goto(`http://localhost:${process.env.PORTA ?? 5173}/?assar&q=0&dpr=1`); await p.waitForSelector('#cards button:not([disabled])', { state: 'attached', timeout: 110000 });
const all = await p.evaluate(async () => { const out = []; for (const [k, u] of window.assar()) { if (u.startsWith('data:image/webp')) { out.push([k, u]); continue; } const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); out.push([k, c.toDataURL('image/webp', .9)]); } return out; });
await b.close(); const keep = new Set(); let total = 0;
for (const [k, u] of all) { const f = k.replace(/[^\w-]/g, '_') + '.webp', d = Buffer.from(u.split(',')[1], 'base64'); if (keep.has(f)) console.log('ATENÇÃO, nome repetido:', f); keep.add(f); total += d.length; writeFileSync(dir + f, d); }
for (const f of readdirSync(dir)) if (f.endsWith('.webp') && !keep.has(f)) unlinkSync(dir + f);
console.log(all.length, 'imagens,', (total / 1024).toFixed(0), 'KB');
