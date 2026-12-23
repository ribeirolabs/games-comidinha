// Onde vai o tempo do carregamento e das trocas de etapa. Uso: node ferramentas/perfil.mjs [arquivo.html] (sem argumento usa dist/index.html)
// Mostra só o tempo de processador (JavaScript): esta máquina não tem placa de vídeo.
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? new URL('../dist/index.html', import.meta.url).href;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 220 } });
const c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 1000 }); await c.send('Profiler.start');
const t0 = Date.now(); await p.goto(url + '?q=0&dpr=1'); await p.waitForSelector('#cards button:not([disabled])', { state: 'attached', timeout: 80000 }); console.log('até o botão:', Date.now() - t0, 'ms');
const { profile } = await c.send('Profiler.stop'), N = new Map(profile.nodes.map(n => [n.id, n])), self = {}, tot = {}; const par = {}; for (const n of profile.nodes) for (const k of n.children ?? []) par[k] = n.id;
profile.samples.forEach((id, i) => { const d = profile.timeDeltas[i] / 1000; let k = id, seen = new Set(); self[N.get(id).callFrame.functionName || '(anon)'] = (self[N.get(id).callFrame.functionName || '(anon)'] ?? 0) + d; while (k) { const f = N.get(k).callFrame.functionName; if (f && !seen.has(f)) { seen.add(f); tot[f] = (tot[f] ?? 0) + d; } k = par[k]; } });
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' | '); console.log('PRÓPRIO', top(self, 22)); console.log('TOTAL', top(tot, 60)); await b.close();
