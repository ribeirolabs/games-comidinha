// Joga sozinho e fotografa cada etapa. Uso: node ferramentas/jogar.mjs [good|bad|raw|veg] [rodadas] [largura altura] [vel qualidade] [url] [pedido, ex.: egg,rice,tomato | pizza,mushroom | burger,cheese,fries | hotdog,ketchup] [menu: meal|pizza|snack]
// Usa dist/index.html: rode npm run build antes.
// RESTAURANTE=praia joga em outro restaurante; SOBREMESA=icecream,vanilla,cherry pede sobremesa depois do prato.
// FOTOS=garfada,reacao fotografa só essas etapas (mais rápido).
// Com DEDO=1 os gestos são toques de verdade (touch), não o mouse.
// good = tudo certo; bad = queima; raw = tira cru e erra os gestos; veg = esquece a verdura (só na refeição). Capturas em capturas/<modo>/
import { createRequire } from 'module'; import { mkdirSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const [mode = 'good', rounds = 1, W = 900, H = 620, vel = 3, q = 0, base = new URL('../dist/index.html', import.meta.url).href, pedido = '', menu = /^pizza/.test(pedido) ? 'pizza' : /^(burger|hotdog)/.test(pedido) ? 'snack' : 'meal'] = process.argv.slice(2), dir = `capturas/${mode}_${W}x${H}_q${q}_${menu}_p${pedido}`; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +W, height: +H }, hasTouch: true });
if (process.env.DEDO) { // troca o mouse por um dedo
  const c = await p.context().newCDPSession(p); let at = [0, 0], on = false; const send = (type, l = [{ x: at[0], y: at[1] }]) => c.send('Input.dispatchTouchEvent', { type, touchPoints: l });
  p.mouse.move = async (x, y, { steps = 1 } = {}) => { const [a, b] = at; for (let i = 1; i <= steps; i++) { at = [a + (x - a) * i / steps, b + (y - b) * i / steps]; if (on) await send('touchMove'); } };
  p.mouse.down = async () => { on = true; await send('touchStart'); }; p.mouse.up = async () => { on = false; await send('touchEnd', []); };
}
const BATATA = process.env.BATATA; let servido = 0; // batata: crua, queimada ou esquecida fora do prato (com ?pedido hotdog,fries)
let certos = 0, errs = 0, n = 0; p.on('pageerror', e => { errs++; console.log('ERRO', e.stack?.slice(0, 500)); }); p.on('console', m => { if (m.type() === 'error') { errs++; console.log('console', m.text().slice(0, 300)); } });
const shot = s => process.env.FOTOS && !process.env.FOTOS.split(',').some(f => s.startsWith(f)) ? 0 : p.screenshot({ path: `${dir}/${String(n++).padStart(2, '0')}_${s}.png` });
const st = () => p.evaluate(() => ({ m: game.S.mode, h: game.hint, s: game.S.served, said: game.S.said, its: game.its }));
const until = async (f, ms = 180000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await st(); if (f(s)) return s; await p.waitForTimeout(40); } await shot('TRAVOU'); throw Error('travou ' + JSON.stringify(s)); };
const rest = ms => p.waitForTimeout(ms / vel);
const tap = async a => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.up(); };
const drag = async (a, c, via) => { await p.mouse.move(...a); await p.mouse.down(); if (via) { await p.mouse.move(...via, { steps: 4 }); await rest(500); for (let k = 1; k <= 10 && await p.evaluate(() => game.S.down); k++) { await p.mouse.move(via[0] + (c[0] - via[0]) * k / 10, via[1] + (c[1] - via[1]) * k / 10); await rest(120); if (k === 3 || k === 6) await shot('passando'); } } else { await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 3 }); await p.mouse.move(...c, { steps: 3 }); } await p.mouse.up(); };
/** Vai e volta com o dedo embaixo, até a etapa acabar. */
const vaivem = async (a, c, n, m) => { for (let k = 0; k < n && (!m || (await st()).m === m); k++) { const u = .5 - .5 * Math.cos(k * .7); await p.mouse.move(a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, { steps: 2 }); await rest(60); if (m && k % 4 === 2) await shot('vaivem'); } };
/** Ketchup e mostarda. MOLHO=rapido | parar | metade | risca (e carneantes | intruso, na montagem): no primeiro molho testa o gesto e confere; o que falta é o tamanho da dica (via até b). */
let inteiro = 0, fora = 0; const falta = h => h?.k === 'squirt' && inteiro ? Math.abs(h.via[0] - h.b[0]) / inteiro : 0;
const bisnaga = async ({ a, via, b }) => {
  const caso = process.env.MOLHO, novo = !inteiro; inteiro ||= Math.abs(via[0] - b[0]); const x = k => [via[0] + (b[0] - via[0]) * k, via[1] + (b[1] - via[1]) * k], solta = async nome => { await p.mouse.up(); await rest(1400); await shot(nome); const f = falta((await st()).h); console.log(nome, 'falta', f.toFixed(2)); return f; };
  await p.mouse.move(...a); await p.mouse.down(); if (novo && caso !== 'rapido' && caso !== 'risca') await p.mouse.move(...via, { steps: 4 });
  if (novo && caso === 'parar') { await rest(3000); await shot('encostou'); if (await solta('parou') < .85) throw Error('pintou parado'); return; }
  if (novo && caso === 'risca') { await p.mouse.move(...via); await p.mouse.move(...b); if (await solta('riscou') < .6) throw Error('pintou de uma vez'); return; }
  if (novo && caso === 'metade') { await rest(700); for (let k = 1; k <= 10; k++) { await p.mouse.move(...x(k / 20)); await rest(150); } await rest(700); const f = await solta('metade'); if (f < .4 || f > .65) throw Error('metade virou outra coisa'); return; }
  // mede dentro da página: quanto do risco aparece no maior quadro, e em quantos segundos do jogo
  if (base.startsWith('http')) await p.evaluate(async T0 => { let e; try { e = await import('/src/core/engine.ts'); } catch { return; } const m = window.medida = []; const f = () => { const h = game.hint; if (window.medida !== m) return; m.push([e.T, h?.k === 'squirt' && Math.abs(h.a[0] - T0) < 2 ? Math.abs(h.via[0] - h.b[0]) : -1]); requestAnimationFrame(f); }; f(); }, a[0]);
  if (novo && caso === 'rapido') { await p.mouse.move(...via); await p.mouse.move(...b); } else { await rest(500); for (let k = 1; k <= 14; k++) { await p.mouse.move(...x(k / 14)); await rest(150); if (k % 3 === 0) await shot('passando'); } }
  const fim = Date.now(), dela = async () => { const h = (await st()).h; return h?.k === 'squirt' && Math.abs(h.a[0] - a[0]) < 2; }; let f = 9; while (Date.now() - fim < 25000 && await dela()) { const g = falta((await st()).h); if (g < f - .12) { f = g; await shot('risco'); } }
  await p.mouse.up(); await rest(900); await shot('molhopronto');
  const m = await p.evaluate(() => { const m = window.medida; window.medida = null; return m ?? null; }); if (m?.length) { const v = m.filter(q => q[1] >= 0), ini = v.findIndex((q, k) => k && q[1] < v[0][1] - .5), fimT = v[v.length - 1][0]; let maior = 0; for (let k = 1; k < v.length; k++) maior = Math.max(maior, (v[k - 1][1] - v[k][1]) / inteiro); console.log('bisnaga', caso ?? '', ': risco em', (fimT - v[Math.max(0, ini - 1)][0]).toFixed(2), 's do jogo; maior salto num quadro', maior.toFixed(3), '; quadros', v.length); }
};
/** Da rua até o salão: toca no restaurante onde ela está e escolhe a comida. */
const entrar = async () => { await shot('rua'); await tap(await p.evaluate(() => game.place(game.P.room))); await until(s => s.m === 'title'); await rest(700); await shot('titulo'); await p.click(`[data-menu=${menu}]`); };
await p.addInitScript(() => { const g = window.engasgos = []; let l = performance.now(); const f = t => { if (t - l > 60) g.push([Math.round(t - l), window.game?.S.mode, window.game?.S.said]); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); window.tarefas = []; new PerformanceObserver(o => o.getEntries().forEach(e => tarefas.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); });
try {
  const t0 = Date.now(); await p.goto(`${base}?q=${q}&vel=${vel}&dpr=1${pedido ? '&admin-pedido=' + pedido : ''}${process.env.RESTAURANTE ? '&admin-restaurante=' + process.env.RESTAURANTE : ''}${process.env.SOBREMESA ? '&admin-sobremesa=' + process.env.SOBREMESA : ''}`); await p.waitForFunction('window.game?.intro', null, { timeout: 240000 }); console.log('a chef apareceu em', Date.now() - t0, 'ms'); await p.waitForFunction('window.game.intro?.play', null, { timeout: 240000 }); console.log('pronto para jogar em', Date.now() - t0, 'ms'); await rest(900); await shot('inicio'); await tap(await p.evaluate(() => game.intro.chef)); await rest(300); await shot('chef_pula'); if ((await st()).m !== 'intro') throw Error('tocar na chef não pode começar o jogo'); await rest(900);
  await tap(await p.evaluate(() => game.intro.play)); await rest(700); await shot('camera'); await until(s => s.m === 'street'); await p.evaluate(() => { engasgos.length = 0; }); await p.waitForTimeout(700); await rest(500); await entrar();
  for (let r = 0; r < +rounds; r++) {
    let s = await until(s => s.m === 'street' || s.m === 'salon' && s.h); if (s.m === 'street') { await entrar(); s = await until(s => s.m === 'salon' && s.h); } await rest(600); // depois de um X ou na sobremesa, já há pedido: vai direto para a cozinha
    const denovo = await p.evaluate(() => !!game.debug.order && !game.debug.carry); certos = s.s; if (!denovo) { await shot('salao'); await tap(s.h.a); await until(s => /Eu quero/.test(s.said)); await rest(2300); await shot('pedido'); }
    s = await until(s => s.m === 'salon' && s.h && (denovo || /cozinha/.test(s.said))); await rest(300); await shot('cozinha'); await tap(s.h.a);
    let last = '', put = 0; const novo = async m => { if (m !== last) { last = m; await rest(500); await shot(m); return true; } return false; };
    for (;;) { // cozinha: segue a dica de cada etapa, com os mesmos gestos dela
      s = await until(s => s.m !== 'busy'); if (s.m === 'salon') break; await novo(s.m); s = await st(); if (!s.h && s.m !== 'stove' && s.m !== 'oven') continue;
      if (s.m === 'cut') { const h = s.h; if (!h) continue; await p.mouse.move(...h.a); await p.mouse.down(); await p.mouse.move((h.a[0] + h.b[0]) / 2, (h.a[1] + h.b[1]) / 2, { steps: 4 }); if (put++ === 0) await shot('cortando'); await p.mouse.move(...h.b, { steps: 4 }); await p.mouse.up(); await rest(450); }
      else if (s.m === 'pick' && s.h?.k === 'pick' && mode === 'raw' && put < 90) { put = 90; await tap(await p.evaluate(() => game.bowl(1))); await rest(1200); await shot('errado'); }
      else if (s.m === 'roll') { // `raw`: um rabisco rápido antes, que não pode abrir tudo; depois idas e voltas calmas
        const { a, b } = s.h, t0 = Date.now(); await shot('massa'); await p.mouse.move(...a); await p.mouse.down(); if (mode === 'raw') { for (let k = 0; k < 14; k++) await p.mouse.move(...(k % 2 ? a : b)); await rest(120); if ((await st()).m !== 'roll') throw Error('rabisco abriu a massa'); await shot('rabisco'); }
        let k = 0; for (; k < 400 && (await st()).m === 'roll'; k++) { const u = .5 - .5 * Math.cos(k * .3); await p.mouse.move(a[0], a[1] + (b[1] - a[1]) * u); await rest(40); if (k % 14 === 9) await shot('abrindo'); } console.log('massa:', k, 'passos,', Date.now() - t0, 'ms'); await p.mouse.up(); await rest(500); }
      else if (s.m === 'sauce' && process.env.MOLHO === 'parcial') { // deixa a direita sem molho e tira o dedo
        const [x, y] = [(s.h.a[0] + s.h.b[0]) / 2, (s.h.a[1] + s.h.b[1]) / 2], R = (s.h.b[0] - s.h.a[0]) * .6; await p.mouse.move(x - R, y - R * .7); await p.mouse.down(); for (let k = 0; k <= 60; k++) await p.mouse.move(x - R + R * 1.42 * k / 60, y + R * .72 * Math.sin(k * .8), { steps: 3 }); await shot('molho'); await p.mouse.up(); await rest(300); await shot('soltou'); await rest(2500); if ((await st()).m === 'sauce') console.log('cobriu pouco, continua'); }
      else if (s.m === 'sauce') { const [x, y] = [(s.h.a[0] + s.h.b[0]) / 2, (s.h.a[1] + s.h.b[1]) / 2], R = (s.h.b[0] - s.h.a[0]) * .62; await p.mouse.move(x - R, y); await p.mouse.down(); for (let k = 0; k < 90 && (await st()).m === 'sauce'; k++) { const r = R * (1 - k / 100); await p.mouse.move(x - r * Math.cos(k * .45), y - r * .75 * Math.sin(k * .45), { steps: 2 }); if (k === 12) await shot('molho'); } await p.mouse.up(); }
      else if (s.m === 'grate' && mode === 'raw' && put < 80) { // só tocar, tocar em outra coisa e parar no meio: nada se perde nem anda sozinho
        put = 80; await tap(s.h.a); await rest(700); await shot('sotocou'); await tap([+W * .5, +H * .85]); await rest(700); await p.mouse.move(...s.h.a); await p.mouse.down(); await p.mouse.move(...s.h.via, { steps: 4 }); await p.mouse.move(...s.h.b, { steps: 4 }); await p.mouse.up(); await rest(900); await shot('parou'); if ((await st()).m !== 'grate') throw Error('ralou sem passear'); }
      else if (s.m === 'pick' && s.h?.k === 'slice') { // da tigela direto para o fatiador, sem soltar; `raw` solta no meio e só toca
        const { a, via, b } = s.h; await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + via[0]) / 2, (a[1] + via[1]) / 2, { steps: 4 }); await shot('pegou'); await p.mouse.move(...via, { steps: 4 }); await rest(400);
        if (mode === 'raw') { await vaivem(via, b, 5); await p.mouse.up(); await rest(700); await shot('parou'); await tap(b); await rest(900); await shot('sotocou'); if ((await st()).m !== 'slice') throw Error('fatiou sem passear'); } else { await vaivem(via, b, 60, 'slice'); await p.mouse.up(); await rest(700); }
      }
      else if (s.m === 'slice') { if (!s.h) continue; await p.mouse.move(...s.h.a); await p.mouse.down(); await vaivem(s.h.via, s.h.b, 60, 'slice'); await p.mouse.up(); await rest(700); }
      else if (s.m === 'stir') { const [x, y] = s.h.a, R = s.h.turn; await p.mouse.move(x + R, y); await p.mouse.down(); for (let k = 0; k < 90 && (await st()).m === 'stir'; k++) { await p.mouse.move(x + R * Math.cos(k * .5), y + R * .7 * Math.sin(k * .5), { steps: 2 }); if (k === 6) await shot('mexendo'); } await p.mouse.up(); }
      else if (s.m === 'stove' || s.m === 'oven') {
        const x = s.its.find(x => x.st === 'cook' && !(BATATA === 'crua' && x.id !== 'fries' && s.its.some(o => o.id === 'fries' && ['raw', 'fly', 'cook'].includes(o.st))) && (x.id === 'fries' && BATATA === 'crua' ? true : x.id === 'fries' && BATATA === 'queimada' ? x.t > x.raw + x.ok + 2.5 : mode === 'raw' ? x.t > 1.2 : mode === 'bad' ? x.t > x.raw + x.ok + 3 : x.t > x.raw + .4));
        if (x) { await shot('ponto'); const [a, c] = await p.evaluate(id => game.out(id), x.id); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 3 }); await shot('tirando'); await p.mouse.move(...c, { steps: 3 }); await p.mouse.up(); await rest(900); }
        else if (s.h?.b && s.its.some(x => x.st === 'raw') && !s.its.some(x => x.st === 'fly')) { await drag(s.h.a, s.h.b); for (let k = 0; k < (BATATA === 'crua' ? 0 : 3); k++) { await rest(450); await shot('preparo'); } }
        else await rest(150);
      }
      else if (BATATA === 'esquecida' && s.m === 'plate' && s.h.k === 'plate' && servido++) { await shot('semBatata'); await tap(await p.evaluate(() => game.bell())); await rest(900); }
      else if (s.m === 'press') { // `raw`: só toca e solta no meio; nada desce sozinho
        const { a, b } = s.h, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (mode === 'raw' && put < 70) { put = 70; await tap(a); await rest(700); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...m, { steps: 4 }); await p.mouse.up(); await rest(900); await shot('meio'); if ((await st()).m !== 'press') throw Error('desceu sozinho'); continue; }
        await p.mouse.move(...a); await p.mouse.down(); for (let k = 1; k <= 8; k++) { await p.mouse.move(a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8); await rest(90); if (k === 3 || k === 5) await shot('empurrando'); } await p.mouse.up(); await rest(500); await shot('palitos'); await rest(400); await shot('palitos'); }
      else if (s.m === 'plate' && (process.env.MOLHO === 'carneantes' && s.h.k === 'squirt' || process.env.MOLHO === 'intruso') && !fora++) { // a carne antes da maionese; ou a maionese sem estar no pedido, que só balança e volta
        const [a, c] = await p.evaluate(i => game.out(i), process.env.MOLHO === 'intruso' ? 'p:mayo' : 'p:meat'); await drag(a, c); await rest(900); await shot(process.env.MOLHO); }
      else if (s.h.k === 'squirt') await bisnaga(s.h);
      else if (mode === 'veg' && s.m === 'plate' && s.h.b && put++ >= 100) { await tap(await p.evaluate(() => game.bell())); await rest(900); }
      else if (s.h.b) { if (s.m === 'plate' && mode === 'veg' && put < 100) put = 100; await drag(s.h.a, s.h.b, s.h.via); await rest(s.m === 'drop' ? 700 : 500); await shot(s.m); await rest(s.m === 'drop' ? 700 : 300); }
      else { await shot('pronto'); await tap(s.h.a); await rest(900); }
    }
    s = await until(s => s.m === 'salon' && s.h && /Leva/.test(s.said)); await rest(300); await shot('levar'); await tap(s.h.a); if (await p.evaluate(() => /carbonara|pasta/.test(game.debug.order.items[0]))) { const come = () => p.evaluate(() => game.debug.cust.some(c => c.p.dine)); await p.waitForFunction(() => game.debug.cust.some(c => c.p.dine), null, { timeout: 90000 }); let k = 0; while (await come()) { await shot('garfada'); k++; } console.log('garfadas fotografadas:', k); } await until(s => /Eca|Ué|Hum|Nossa|Uau/.test(s.said) && s.m === 'busy'); await rest(900); await shot('reacao'); s = await st(); if (s.s > certos) for (let k = 0; k < 5; k++) { await rest(450); await shot('comendo'); } console.log(`rodada ${r + 1}:`, s.said, '| certos:', s.s);
  }
  await until(s => s.m === 'street' || s.m === 'salon' && s.h); await shot('fim'); console.log('maiores engasgos (ms, etapa, fala):', JSON.stringify(await p.evaluate(() => engasgos.sort((a, b) => b[0] - a[0]).slice(0, 8)))); console.log(errs ? `${errs} erros` : 'tudo certo');
} catch (e) { console.log(e.message.slice(0, 600)); errs++; }
await b.close(); process.exit(errs ? 1 : 0);
