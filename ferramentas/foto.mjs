// Foto de uma vista da vitrine. Uso: node ferramentas/foto.mjs arquivo/vista saida.png [largura altura segundos qualidade]
// Restaurante: R=praia node ferramentas/foto.mjs salon/gente saida.png
// Precisa do servidor: npm run dev (porta 5173; outra: PORTA=5199)
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const [v, out, W = 900, H = 620, t = .5, q = 2] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on('pageerror', e => console.log('ERRO', e.stack?.slice(0, 600))); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|GL Driver/i.test(m.text())) console.log(m.type(), m.text().slice(0, 600)); });
await p.goto(`http://localhost:${process.env.PORTA ?? 5173}/vitrine.html?v=${v}${process.env.R ? '&r=' + process.env.R : ''}&foto=${t}&q=${q}`);
try { await p.waitForFunction('window.pronto', null, { timeout: 90000 }); await p.screenshot({ path: out }); console.log('ok', out); } catch (e) { console.log(e.message.slice(0, 300)); }
await b.close();
