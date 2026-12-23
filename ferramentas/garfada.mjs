// Cliente comendo macarrão, quadro a quadro. Uso: PORTA=5241 node ferramentas/garfada.mjs pasta "prato=redpasta&quem=1&mesa=1" 0.1,0.4,0.6 [largura altura qualidade]
// No lugar dos tempos, "gif" = todos os quadros, 12 por segundo.
import { createRequire } from 'module'; import { mkdirSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, q = '', times = 'gif', W = 720, H = 540, qual = 2] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', e => console.log('ERRO', e.stack?.slice(0, 600))); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|GL Driver/i.test(m.text())) console.log(m.type(), m.text().slice(0, 900)); });
await p.goto(`http://localhost:${process.env.PORTA ?? 5173}/vitrine.html?v=comer/garfada&foto=.01&q=${qual}&${q}`);
try {
  await p.waitForFunction('window.pronto', null, { timeout: 90000 }); const l = times === 'gif' ? Array.from({ length: 70 }, (_, i) => i / 12) : times.split(',').map(Number); let t = 0, n = 0;
  for (const to of l) { const k = Math.max(1, Math.round((to - t) * 60)); await p.evaluate(k => window.passo(1 / 60, k), k); t += k / 60; await p.screenshot({ path: `${dir}/${String(n++).padStart(3, '0')}.png` }); } console.log('ok', n);
} catch (e) { console.log(e.message.slice(0, 300)); }
await b.close();
