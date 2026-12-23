// Joga sozinho e fotografa cada etapa. Uso: node ferramentas/jogar.mjs [good|bad|raw|veg] [rodadas] [largura altura] [vel qualidade] [url] [primeiro pedido]
// Usa dist/index.html: rode npm run build antes.
// good = tudo certo; bad = queima; raw = tira cru; veg = esquece a verdura. Capturas em capturas/<modo>/
import { createRequire } from 'module'; import { mkdirSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const [mode = 'good', rounds = 1, W = 900, H = 620, vel = 3, q = 0, base = new URL('../dist/index.html', import.meta.url).href, pedido = 0] = process.argv.slice(2), dir = `capturas/${mode}_${W}x${H}_q${q}_p${pedido}`; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +W, height: +H }, hasTouch: true });
let errs = 0, n = 0; p.on('pageerror', e => { errs++; console.log('ERRO', e.stack?.slice(0, 500)); }); p.on('console', m => { if (m.type() === 'error') { errs++; console.log('console', m.text().slice(0, 300)); } });
const shot = s => p.screenshot({ path: `${dir}/${String(n++).padStart(2, '0')}_${s}.png` });
const st = () => p.evaluate(() => ({ m: game.S.mode, h: game.hint, s: game.S.served, said: game.S.said, its: game.its }));
const until = async (f, ms = 50000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await st(); if (f(s)) return s; await p.waitForTimeout(40); } await shot('TRAVOU'); throw Error('travou ' + JSON.stringify(s)); };
const rest = ms => p.waitForTimeout(ms / vel);
const tap = async a => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.up(); };
const drag = async (a, c) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 3 }); await p.mouse.move(...c, { steps: 3 }); await p.mouse.up(); };
try {
  await p.goto(`${base}?q=${q}&vel=${vel}&dpr=1&pedido=${pedido}`); await p.waitForSelector('#go:not([disabled])', { timeout: 60000 }); await p.waitForTimeout(700); await rest(500); await shot('titulo'); await p.click('#go');
  for (let r = 0; r < +rounds; r++) {
    let s = await until(s => s.m === 'salon' && s.h); await rest(600); await shot('salao'); await tap(s.h.a); await until(s => /Eu quero/.test(s.said)); await rest(2300); await shot('pedido');
    s = await until(s => s.m === 'salon' && s.h && /cozinha/.test(s.said)); await rest(300); await shot('cozinha'); await tap(s.h.a); s = await until(s => s.m === 'cut' || s.m === 'stove');
    if (s.m === 'cut') { await rest(900); await shot('corte'); s = await st(); // um arrasto comprido, para todo lado, sem soltar
      await p.mouse.move(W / 2, H / 2); await p.mouse.down(); let k = 0; while ((s = await st()).m === 'cut' && k < 400) { k++; await p.mouse.move(W / 2 + Math.sin(k) * 60, H / 2 + Math.cos(k * 1.7) * 60, { steps: 2 }); if (k === 5) await shot('cortando'); } await p.mouse.up(); await shot('cortado'); }
    s = await until(s => s.m === 'stove'); await rest(300); await shot('fogao'); const c = s.its.length; for (let i = 0; i < c; i++) { s = await until(s => s.its.some(x => x.st === 'raw') && s.h?.b); await drag(s.h.a, s.h.b); await rest(900); }
    const ok = x => x.st === 'cook' && (mode === 'raw' ? x.t > 1.2 : mode === 'bad' ? x.t > x.raw + x.ok + 3 : x.t > x.raw + .5); await rest(600); await shot('fritando');
    for (let i = 0; i < c; i++) { s = await until(s => s.its.some(ok)); const x = s.its.find(ok), j = s.its.indexOf(x); await shot('ponto'); await tap(await p.evaluate(([id, two]) => { const g = document.querySelectorAll('.gauge'); const e = [...g].at(two && g.length > 1 && id === 'rice' ? 1 : 0).getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }, [x.id, c > 1])); await until(s => s.its[j]?.st !== 'cook'); }
    s = await until(s => s.m === 'plate' && s.h); await rest(300); await shot('montar'); for (let i = 0; i < 5; i++) { s = await until(s => s.h); if (!s.h.b || (mode === 'veg' && i === 1)) break; await drag(s.h.a, s.h.b); await rest(700); } await shot('prato'); await tap(await p.evaluate(() => game.bell()));
    s = await until(s => s.m === 'salon' && s.h && /Leva/.test(s.said)); await rest(300); await shot('levar'); await tap(s.h.a); await until(s => /Eca|Ué|Hum|Nossa|Uau/.test(s.said) && s.m === 'busy'); await rest(900); await shot('reacao'); s = await st(); console.log(`rodada ${r + 1}:`, s.said, '| certos:', s.s);
  }
  await until(s => s.m === 'salon' && s.h); await shot('fim'); console.log(errs ? `${errs} erros` : 'tudo certo');
} catch (e) { console.log(e.message.slice(0, 600)); errs++; }
await b.close(); process.exit(errs ? 1 : 0);
