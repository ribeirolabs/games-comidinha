/** Efeitos sonoros feitos na hora com Web Audio, sem arquivos. */
let ac: AudioContext | undefined, master: GainNode, muted = false, nb: AudioBuffer;
const VOL = .55;
type Loop = { s: AudioBufferSourceNode; g: GainNode }; const loops: Record<string, Loop> = {};

export function startAudio() {
  if (!ac) try {
    ac = new AudioContext(); master = ac.createGain(); master.gain.value = muted ? 0 : VOL;
    const c = ac.createDynamicsCompressor(); master.connect(c); c.connect(ac.destination);
    nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  } catch { /* sem som */ }
  void ac?.resume();
}
export function toggleMute() { muted = !muted; if (ac) master.gain.value = muted ? 0 : VOL; return muted; }
document.addEventListener('visibilitychange', () => { if (document.hidden) void ac?.suspend(); else void ac?.resume(); });

function note(f: number, d = .15, v = .3, type: OscillatorType = 'sine', at = 0, f2?: number) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .02);
}
function noise(d: number, v: number, f: number, q = 1, at = 0, f2?: number): Loop | undefined {
  if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; s.connect(b); b.connect(g); g.connect(master);
  if (d) { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.start(t, Math.random()); s.stop(t + d); } else { g.gain.value = 0; g.gain.linearRampToValueAtTime(v, t + .2); s.start(); }
  return { s, g };
}
export const sfx = {
  pop: () => note(420, .12, .3, 'sine', 0, 900), tap: () => note(700, .07, .2, 'triangle'), step: () => { noise(.06, .16, 420, 2); note(130, .05, .1, 'sine', 0, 80); },
  /** faca atravessando o peixe */ slice: () => noise(.12, .22, 2600, .9, 0, 1500),
  /** faca batendo na tábua */ cut: () => { noise(.09, .5, 1500, .8); note(210, .09, .4, 'triangle', 0, 90); },
  plim: () => { note(1318, .5, .35); note(1760, .7, .3, 'sine', .12); note(2637, .7, .12, 'sine', .12); },
  bell: () => { for (const [f, v] of [[1568, .4], [3140, .15], [4200, .08]]) note(f, 1.3, v); }, door: () => { note(880, .4, .22); note(698, .6, .22, 'sine', .18); },
  plop: () => { note(300, .14, .4, 'sine', 0, 120); noise(.1, .2, 900); }, crack: () => { noise(.05, .5, 3200, .8); noise(.07, .35, 2200, .8, .07); },
  /** casca do ovo batendo na borda */ knock: () => { note(1250, .05, .25, 'triangle', 0, 700); noise(.04, .4, 2600, 1); },
  nope: () => { note(330, .12, .2, 'triangle'); note(262, .18, .2, 'triangle', .13); },
  grains: () => { for (let i = 0; i < 14; i++) noise(.04, .1 + Math.random() * .1, 2500 + Math.random() * 2500, 2, i * .045); },
  /** rolo na massa */ roll: () => { noise(.16, .16, 260, .8); note(95, .12, .16, 'sine', 0, 70); }, /** colher espalhando o molho */ spread: () => noise(.18, .13, 700, .9, 0, 420),
  /** bisnaga */ squirt: () => { noise(.9, .16, 520, 2.2, 0, 900); note(150, .5, .07, 'sawtooth', 0, 105); },
  /** batedor e colher */ stir: () => { noise(.13, .14, 1500, 1.4, 0, 900); note(1900, .04, .03, 'triangle'); }, /** creme caindo */ cream: () => noise(1.1, .16, 480, 1.2, 0, 300),
  /** aperta a bisnaga enquanto o dedo anda */ squeeze: () => { noise(.24, .15, 560, 2.2, 0, 820); note(150, .2, .05, 'sawtooth', 0, 120); },
  /** liquidificador ligado */ blend: () => { noise(2.1, .13, 900, 1.6, 0, 1500); note(170, 2.1, .07, 'sawtooth', 0, 230); }, /** leite caindo */ milk: () => noise(.9, .14, 620, 1.1, 0, 420),
  /** boleador raspando o sorvete */ scoop: () => noise(.32, .2, 900, .8, 0, 380),
  /** queijo no ralador: uma raspada para lá, outra para cá */ grate: (back: boolean) => { noise(.13, .15, back ? 2500 : 3300, 1.3, 0, back ? 3500 : 2100); note(back ? 940 : 820, .05, .03, 'triangle'); },
  /** uma rodela passando na lâmina: um risco curto e a rodela batendo na tigela */ thin: (n: number) => { noise(.07, .2, 3000, 1.5, 0, 5200); note(520 + (n % 3) * 60, .05, .09, 'triangle', .02, 300); },
  /** meia fruta girando no espremedor: molhado e macio, uma torcida para lá, outra para cá */ juice: (back: boolean) => { noise(.19, .2, back ? 620 : 860, 2.4, 0, back ? 1050 : 480); note(back ? 230 : 280, .12, .1, 'sine', .02, back ? 330 : 170); noise(.05, .06, 2600, 2, .06); },
  /** um gole pelo canudo; `end` = o copo acabando */ sip: (end = false) => { for (let i = 0; i < 3; i++) note(330 + i * 70, .12, .16, 'sine', .08 + i * .19, 560 + i * 90); noise(.6, .1, 700, 3, 0, 1500); if (end) for (let i = 0; i < 6; i++) { noise(.05, .22, 900 + (i % 2) * 500, 3, .45 + i * .06); note(180 + (i % 3) * 50, .05, .08, 'triangle', .45 + i * .06, 320); } },
  /** batata atravessando a grade */ crunch: () => { noise(.08, .3, 1300, 1.1, 0, 700); note(170, .06, .16, 'triangle', 0, 110); },
  /** batata entrando no óleo */ sizzle: () => { noise(.9, .3, 4600, .7, 0, 6200); note(260, .12, .25, 'sine', 0, 120); },
  /** garfo girando no prato */ twirl: () => { for (let i = 0; i < 3; i++) { noise(.12, .07, 1300, 1.6, i * .13, 800); note(2500 + i * 160, .06, .03, 'triangle', i * .13); } },
  /** sluuurp: o último fio de macarrão */ slurp: () => { noise(.36, .3, 520, 3.2, 0, 2600); note(210, .34, .1, 'triangle', 0, 880); note(620, .07, .22, 'sine', .35, 1250); },
  dish: () => { note(2100, .18, .14); note(3300, .12, .06); noise(.05, .15, 1800); },
  yay: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { note(f, .28, .25, 'triangle', i * .11); note(f * 2, .2, .08, 'sine', i * .11); }),
  sad: () => [392, 370, 349, 311].forEach((f, i) => note(f, i === 3 ? .8 : .24, .3, 'triangle', i * .24, i === 3 ? 250 : f * .97)),
  munch: () => { for (let i = 0; i < 4; i++) noise(.09, .35, 1100 + i * 90, 1.5, i * .28); }, burn: () => { note(300, .3, .15, 'sawtooth', 0, 180); noise(.8, .25, 4200, .6); },
  /** cadeado soltando */ unlock: () => { noise(.05, .4, 3400, 2); note(1900, .12, .22, 'triangle', .02, 2500); noise(.05, .35, 2400, 2, .16); note(1200, .2, .2, 'triangle', .16); },
  /** corrente caindo */ chain: () => { for (let i = 0; i < 9; i++) { note(2300 + Math.random() * 1500, .07, .07, 'triangle', i * .055); noise(.04, .13, 4200, 3, i * .055); } },
  whoosh: () => noise(.35, .2, 500, .7, 0, 1800), coin: () => { note(988, .1, .25, 'triangle'); note(1319, .35, .25, 'triangle', .08); },
};
const LOOPS = { fry: [.1, 5200, .5], boil: [.16, 420, 1.5], pour: [.2, 1150, 1.1] } as const;
export function loop(k: keyof typeof LOOPS) { if (loops[k]) return; const [v, f, q] = LOOPS[k], l = noise(0, v, f, q); if (l) loops[k] = l; }
export function stopLoop(k: keyof typeof LOOPS) { const l = loops[k]; if (!l || !ac) return; delete loops[k]; l.g.gain.cancelScheduledValues(ac.currentTime); l.g.gain.setValueAtTime(l.g.gain.value, ac.currentTime); l.g.gain.linearRampToValueAtTime(0, ac.currentTime + .15); l.s.stop(ac.currentTime + .2); }
