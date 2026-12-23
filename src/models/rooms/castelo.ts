import * as THREE from 'three';
import { contact, mat } from '../../core/materials';
import { ball, lathe, paint, tube, wobble } from '../../core/shapes';
import { bumps, colorTex, drawTex, hex, memo, mixRGB, normalTex, rep, tileNoise } from '../../core/textures';
import { clamp, mix, PI, rng, smoothstep } from '../../core/util';
import { coin, fuse, weldNormals } from '../leve';
import { box, Build, CHAIR_Z, floorSheet, HIGH, KX, lightMat, M as K, quad, SEAT_H, SPAN, SUN, TABLE_H, TABLE_X, TABLE_Z, WALL, type Geo, type R3 } from './kit';
import { roomKey, type Room } from './types';

/** O castelo de conto de fadas: pedra clara, vitrais de flor, coração e sol, estandartes e cadeiras de trono. */
const key = (n: string) => roomKey('castelo', n);
const C = { trim: '#fbeedd', gold: '#dfae50', plum: '#7d4fa3', rose: '#e0679a', cloth: '#dfc9e6', lilac: '#c3a5dc', lead: '#6a4a63' };

/** Blocos em fiadas desencontradas: distância até a junta (em unidades do mundo) e número do bloco. */
function blocks(u: number, v: number, nx: number, ny: number, w: number, h: number) {
  const j = Math.floor(v * ny), x = u * nx + (j % 2) * .5, i = Math.floor(x) % nx, a = x % 1, b = v * ny % 1, n = (tileNoise(u, v, 9, 4, 2) - .5) * .02;
  // canto arredondado: soma as duas distâncias perto da quina
  const p = Math.min(a, 1 - a) * w, q = Math.min(b, 1 - b) * h, r = .06, e = p < r && q < r ? r - Math.hypot(r - p, r - q) : Math.min(p, q); return { e: e + n, id: (i * 5 + j * 3) % 7 };
}
function stoneMat(name: string, tones: string[], gap: string, nx: number, ny: number, w: number, h: number, bump: number) {
  return memo('castelo:' + name, () => {
    const T = tones.map(hex), G = hex(gap);
    const map = colorTex(key(name), 512, 512, (u, v) => { const { e, id } = blocks(u, v, nx, ny, w, h), k = .93 + tileNoise(u, v, 11, 2, 4) * .14, p = T[id % T.length]; return mixRGB(G, [p[0] * k, p[1] * k, p[2] * k], smoothstep(.006, .03, e)); });
    const nm = normalTex(key(name), 512, 512, bump, (u, v) => smoothstep(0, .055, blocks(u, v, nx, ny, w, h).e) + tileNoise(u, v, 16, 5, 3) * .28);
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.7, .7), roughness: .9 });
  });
}
/** Faz o tecido (ou a chama) andar na placa de vídeo, conforme o atributo `sway`. */
function moving<T extends THREE.Material>(m: T, code: string) {
  m.userData.t = { value: 0 };
  m.onBeforeCompile = s => { s.uniforms.uT = m.userData.t; s.vertexShader = 'attribute float sway;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;' + code); }; return m;
}
const WU = 2.7, WV = 1.88; // uma repetição da parede: 3 blocos por 4 fiadas
const M = { ...K,
  wall: () => stoneMat('parede', ['#ead7c0', '#e2cab1', '#efdfcb', '#e6cdba', '#e8d3b8', '#dfc6b0', '#edd9c7'], '#c3a48c', 3, 4, WU / 3, WV / 4, 3.2),
  floor: () => stoneMat('piso', ['#c3a083', '#ba9678', '#caa98d', '#c29c86', '#bd9a7a', '#b48f73', '#c7a48b'], '#94735e', 3, 4, 1.45, 1.09, 2),
  trim: () => mat.clay(C.trim), gold: () => mat.iron(C.gold),
  glassArt: () => memo('castelo:vitral', () => new THREE.MeshBasicMaterial({ map: vitral(), color: new THREE.Color(1.2, 1.17, 1.14) })),
  rug: () => memo('castelo:tapete', () => {
    const m = mat.cloth('#ffffff', 4).clone(); m.sheen = 0; m.map = drawTex(key('tapete'), 256, 256, (g, w, h) => {
      g.fillStyle = '#6d4488'; g.fillRect(0, 0, w, h); const at = (x: number, y: number, f: () => void) => { for (const X of [x - w, x, x + w]) for (const Y of [y - h, y, y + h]) { g.save(); g.translate(X, Y); f(); g.restore(); } };
      g.lineWidth = 7; g.strokeStyle = '#7e5599'; g.beginPath(); for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { g.moveTo(k * w, s < 0 ? 0 : h); g.lineTo(k * w + w, s < 0 ? h : 0); } g.stroke();
      for (const [x, y] of [[w / 2, 0], [0, h / 2]]) at(x, y, () => { g.fillStyle = '#9470ad'; heart(g, 0, 2, 30); });
      for (const [x, y] of [[0, 0], [w / 2, h / 2]]) at(x, y, () => { g.fillStyle = '#e2b45c'; g.rotate(PI / 4); g.fillRect(-9, -9, 18, 18); });
    }); return m;
  }),
  flag: () => memo('castelo:pano', () => moving(new THREE.MeshStandardMaterial({ map: flagTex(), normalMap: rep(bumps.weave(), 3), normalScale: new THREE.Vector2(.5, .5), roughness: .95, side: THREE.DoubleSide }), 'transformed.z+=sway*(.045+.05*sin(uT*1.25+position.x*2.6-position.y*2.1));transformed.x+=sway*.02*sin(uT*.8+position.x*3.);')),
  flame: () => memo('castelo:chama', () => moving(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.4, 1.25) }), 'float q=position.x*9.+position.z*13.;transformed.y+=sway*.035*sin(uT*4.3+q);transformed.x+=sway*.022*sin(uT*2.9+q*1.7);')),
};

// ---- desenhos: os mesmos símbolos no vidro, no pano e na luz do chão ----
type G2 = CanvasRenderingContext2D;
function heart(g: G2, x: number, y: number, r: number) { g.beginPath(); g.moveTo(x, y + r * .92); g.bezierCurveTo(x - r * 1.5, y - r * .1, x - r * .85, y - r * 1.15, x, y - r * .42); g.bezierCurveTo(x + r * .85, y - r * 1.15, x + r * 1.5, y - r * .1, x, y + r * .92); g.fill(); }
function flower(g: G2, x: number, y: number, r: number, petals: string[], core: string, line?: () => void) {
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 - PI / 2; g.fillStyle = petals[i % petals.length]; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .6, r * .42, r * .32, a, 0, 7); g.fill(); line?.(); }
  g.fillStyle = core; g.beginPath(); g.arc(x, y, r * .29, 0, 7); g.fill(); line?.();
}
function sun(g: G2, x: number, y: number, r: number, ray: string, core: string, line?: () => void) {
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; g.fillStyle = ray; g.beginPath(); for (const [q, d] of [[-.3, .6], [0, 1.04], [.3, .6]]) g.lineTo(x + Math.cos(a + q) * r * d, y + Math.sin(a + q) * r * d); g.closePath(); g.fill(); line?.(); }
  g.fillStyle = core; g.beginPath(); g.arc(x, y, r * .54, 0, 7); g.fill(); line?.();
}
/** Símbolo de cada janela: 0 flor, 1 coração, 2 sol. */
function symbol(g: G2, i: number, x: number, y: number, r: number, line?: () => void, pink = '#ec4377') {
  if (i === 0) flower(g, x, y, r, [pink, '#b56bd6'], '#ffce4d', line);
  if (i === 1) { g.fillStyle = pink; heart(g, x, y + r * .06, r * .84); line?.(); }
  if (i === 2) sun(g, x, y, r, '#ff9d3c', '#ffd34f', line);
}
const W = 1.42, Y0 = 1.3, SP = 3.02, WH = SP + W / 2 - Y0, WIN = [-5.925, -3.275, -.625], CLEAR = { x: W / 2 - .15, y0: .15, y1: 1.12 }; // largura, peitoril, começo do arco, altura, vidro transparente
/** Três vitrais lado a lado; a parte de baixo, onde o vidro é transparente, leva losangos claros para as janelas do alto. */
const vitral = () => drawTex(key('vitral'), 1024, 512, (g, w, h) => {
  g.fillStyle = C.lead; g.fillRect(0, 0, w, h); const s = h / WH, cw = w * .333;
  for (let i = 0; i < 3; i++) {
    const k = cw / (W * s); g.save(); g.beginPath(); g.rect(i * cw, 0, cw, h); g.clip(); g.translate((i + .5) * cw, 0); g.scale(k, 1);
    const R = W / 2 * s, cy = R, line = (q = .026) => { g.lineWidth = q * s; g.strokeStyle = C.lead; g.lineJoin = 'round'; g.stroke(); }, B = .13 * s;
    const pal = [['#8fc9f0', '#c9b0ee', '#a6dcd6', '#f4b7d2'], ['#b9a2ec', '#8fc5ef', '#dcb4ea', '#a9d5f3'], ['#93c9f2', '#b7a5ec', '#8fd6da', '#c7b6f0']][i], rim = ['#f7a13e', '#e75b90', '#ffd052', '#8a5cc7'];
    // raios de cor em volta do medalhão
    for (let a = 0; a < 12; a++) { g.fillStyle = pal[a % 4]; g.beginPath(); g.moveTo(0, cy); g.lineTo(Math.cos(a / 6 * PI) * 3 * R, cy + Math.sin(a / 6 * PI) * 3 * R); g.lineTo(Math.cos((a + 1) / 6 * PI) * 3 * R, cy + Math.sin((a + 1) / 6 * PI) * 3 * R); g.closePath(); g.fill(); line(.018); }
    // embaixo: losangos pálidos
    const ty = h - CLEAR.y1 * s; g.save(); g.beginPath(); g.rect(-R, ty, R * 2, h); g.clip(); g.fillStyle = '#d6ecf8'; g.fillRect(-R, ty, R * 2, h); const D = .37 * s;
    for (let a = -4; a < 5; a++) for (let b = -1; b < 5; b++) { const x = (a + (b & 1) / 2) * D, y = ty + b * D * .62; g.fillStyle = ['#cfe8f8', '#e6d9f7', '#fbe0ea', '#fdf0cc'][(a * 3 + b * 5 + 40) % 4]; g.beginPath(); g.moveTo(x, y - D * .62); g.lineTo(x + D / 2, y); g.lineTo(x, y + D * .62); g.lineTo(x - D / 2, y); g.closePath(); g.fill(); line(.014); } g.restore();
    // medalhão com o símbolo
    g.beginPath(); g.arc(0, cy + .04 * s, .52 * s, 0, 7); g.fillStyle = ['#fff3cb', '#ffe9b8', '#8fd0f5'][i]; g.fill(); line(.045); symbol(g, i, 0, cy + .04 * s, .44 * s, () => line(.022));
    // cercadura de pedacinhos coloridos
    const n = 9; for (let a = 0; a < n; a++) { g.fillStyle = rim[a % 4]; g.beginPath(); g.arc(0, cy, R, PI + a / n * PI, PI + (a + 1) / n * PI); g.arc(0, cy, R - B, PI + (a + 1) / n * PI, PI + a / n * PI, true); g.closePath(); g.fill(); line(.02); }
    const L = h - cy, q = 6; for (const e of [-1, 1]) for (let a = 0; a < q; a++) { g.fillStyle = rim[(a + (e < 0 ? 1 : 2)) % 4]; g.beginPath(); g.rect(e < 0 ? -R : R - B, cy + a / q * L, B, L / q); g.fill(); line(.02); }
    for (let a = 0; a < 5; a++) { g.fillStyle = rim[(a + 3) % 4]; g.beginPath(); g.rect(-R + B + a / 5 * (R - B) * 2, h - B, (R - B) * 2 / 5, B); g.fill(); line(.02); }
    g.restore();
  }
});
/** A mesma janela, só a luz que ela deixa no chão: preto não ilumina. */
const lightTex = () => drawTex(key('luz'), 768, 384, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const cw = w / 3; g.filter = 'blur(2.5px)';
  for (let i = 0; i < 3; i++) {
    g.save(); g.translate((i + .5) * cw, 0); const R = cw * .42, cy = R + cw * .08, bot = h - cw * .08; g.beginPath(); g.arc(0, cy, R, PI, 0); g.lineTo(R, bot); g.lineTo(-R, bot); g.closePath(); g.clip();
    const soft = ['#5b8fe0', '#9a68dc', '#48b0b8', '#c968c8']; for (let a = 0; a < 12; a++) { g.fillStyle = soft[(a + i) % 4]; g.beginPath(); g.moveTo(0, cy); g.lineTo(Math.cos((a + .06) / 6 * PI) * 4 * R, cy + Math.sin((a + .06) / 6 * PI) * 4 * R); g.lineTo(Math.cos((a + .94) / 6 * PI) * 4 * R, cy + Math.sin((a + .94) / 6 * PI) * 4 * R); g.fill(); }
    const top = cy + R * 1.05; g.fillStyle = '#000'; g.fillRect(-R, top, R * 2, h); g.fillStyle = '#d6ac86'; for (const x of [-1, 1]) for (let y = 0; y < 2; y++) g.fillRect(x < 0 ? -R : 5, top + 8 + y * (bot - top - 4) / 2, R - 5, (bot - top) / 2 - 12);
    g.fillStyle = '#000'; g.beginPath(); g.arc(0, cy, R * .84, 0, 7); g.fill(); g.fillStyle = ['#a8905c', '#a88468', '#3f7cc4'][i]; g.beginPath(); g.arc(0, cy, R * .78, 0, 7); g.fill();
    symbol(g, i, 0, cy, R * .66, () => { g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); }, '#ea4ba6'); g.restore();
  }
});
/** Tinge o chão em vez de só clarear (o piso já é claro): cor onde há vidro, nada onde a textura é preta. */
const lightArt = () => memo('castelo:luzcor', () => {
  const m = new THREE.MeshBasicMaterial({ map: lightTex(), color: new THREE.Color(1.5, 1.5, 1.5), transparent: true, opacity: .55, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=smoothstep(.0,.25,max(sampledDiffuseColor.r,max(sampledDiffuseColor.g,sampledDiffuseColor.b)));'); }; return m;
});
/** Estandartes: coroa no roxo, estrela no rosa, coração no dourado. */
const flagTex = () => drawTex(key('estandarte'), 768, 512, (g, w, h) => {
  const cw = w / 3; [['#7b4aa4', '#9466ba'], ['#de6093', '#ec86af'], ['#e3b04e', '#f0c874']].forEach(([a, b], i) => {
    const x = (i + .5) * cw, tr = i === 2 ? '#a4508e' : '#f0c463'; g.fillStyle = a; g.fillRect(i * cw, 0, cw, h); g.fillStyle = b; g.fillRect(x - 58, 0, 116, h);
    g.fillStyle = tr; g.fillRect(i * cw, 0, 17, h); g.fillRect((i + 1) * cw - 17, 0, 17, h); g.fillRect(i * cw, h - 26, cw, 26); g.fillRect(i * cw, 0, cw, 20);
    const y = h * .44; g.fillStyle = ['#ffd873', '#fff3da', '#d64f88'][i]; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = g.fillStyle;
    if (i === 0) { g.beginPath(); for (const [px, py] of [[-58, 42], [-70, -34], [-32, 0], [0, -58], [32, 0], [70, -34], [58, 42]]) g.lineTo(x + px, y + py); g.closePath(); g.fill(); g.stroke(); for (const [px, py] of [[-70, -44], [0, -68], [70, -44]]) { g.beginPath(); g.arc(x + px, y + py, 14, 0, 7); g.fill(); } g.fillStyle = '#e0679a'; for (const px of [-34, 0, 34]) { g.beginPath(); g.arc(x + px, y + 24, 9, 0, 7); g.fill(); } }
    if (i === 1) { g.beginPath(); for (let k = 0; k < 10; k++) { const q = k / 10 * PI * 2 - PI / 2, r = k % 2 ? 34 : 70; g.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r); } g.closePath(); g.fill(); g.stroke(); }
    if (i === 2) heart(g, x, y, 68);
  });
});
/** Colinas e as torres do reino vizinho, em tons lavados. */
const outside = () => memo('castelo:out', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.08, 1.06, 1.04), map: drawTex(key('reino'), 1024, 512, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h * .7); for (const [t, c] of [[0, '#62b2ec'], [.42, '#a3d5f5'], [.72, '#fbdfe4'], [1, '#fdeed8']] as const) s.addColorStop(t, c); g.fillStyle = s; g.fillRect(0, 0, w, h);
  const r = rng(6), hill = (y: number, a: number, f: number, o: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / w * f + o) * a); g.lineTo(w, h); g.fill(); };
  const cloud = (x: number, y: number, k: number) => { g.fillStyle = 'rgba(255,255,255,.85)'; for (const [a, b, q] of [[-26, 4, 15], [-8, -6, 20], [14, -2, 17], [32, 5, 12]]) { g.beginPath(); g.arc(x + a * k, y + b * k, q * k, 0, 7); g.fill(); } g.fillRect(x - 28 * k, y + 4 * k, 62 * k, 13 * k); };
  cloud(110, 150, .9); cloud(480, 130, 1); cloud(770, 160, .9); cloud(330, 170, .7);
  hill(222, 12, 13, 0, '#a5d3b4'); hill(246, 12, 10, 2, '#86c485');
  const tower = (x: number, base: number, H: number, q: number, roof: string) => {
    const t = base - H; g.fillStyle = '#fbeadb'; g.fillRect(x - q, t, q * 2, H); g.fillStyle = '#e6cbc4'; g.fillRect(x + q * .3, t, q * .7, H); g.fillStyle = '#f7dfd0'; g.fillRect(x - q * 1.22, t - 4, q * 2.44, 10);
    g.fillStyle = roof; g.beginPath(); g.moveTo(x - q * 1.4, t - 3); g.quadraticCurveTo(x - q * .4, t - q * 1.3, x, t - q * 3.1); g.quadraticCurveTo(x + q * .4, t - q * 1.3, x + q * 1.4, t - 3); g.fill(); g.fillStyle = 'rgba(90,40,110,.16)'; g.beginPath(); g.moveTo(x + q * .3, t - 3); g.lineTo(x, t - q * 3.1); g.quadraticCurveTo(x + q * .4, t - q * 1.3, x + q * 1.4, t - 3); g.fill();
    g.strokeStyle = '#b58a5c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, t - q * 3); g.lineTo(x, t - q * 3.1 - 16); g.stroke(); g.fillStyle = '#f3b94d'; g.beginPath(); g.moveTo(x, t - q * 3.1 - 16); g.lineTo(x + 14, t - q * 3.1 - 11); g.lineTo(x, t - q * 3.1 - 5); g.fill();
    g.fillStyle = '#8b78ae'; g.beginPath(); g.arc(x - q * .15, t + 24, q * .27, PI, 0); g.lineTo(x + q * .12, t + 38); g.lineTo(x - q * .42, t + 38); g.fill();
  };
  const wallBit = (x0: number, x1: number, y: number, b: number) => { g.fillStyle = '#f3dccd'; g.fillRect(x0, y, x1 - x0, b - y); for (let x = x0; x < x1 - 4; x += 14) g.fillRect(x, y - 7, 8, 8); };
  // um pedacinho de castelo para cada janela
  tower(128, 262, 42, 13, '#e58bb0'); wallBit(128, 200, 230, 262); tower(196, 264, 66, 17, '#9b7fd0');
  tower(468, 268, 40, 13, '#e58bb0'); wallBit(470, 560, 230, 268); tower(560, 268, 44, 13, '#8fb4e6'); tower(514, 268, 74, 19, '#9b7fd0');
  tower(812, 264, 70, 17, '#e58bb0'); wallBit(812, 892, 232, 264); tower(884, 264, 40, 13, '#9b7fd0');
  hill(268, 9, 9, 1, '#6cb465'); for (let i = 0; i < 60; i++) { const x = r() * w, y = 276 + r() * 22, q = 9 + r() * 9; g.fillStyle = ['#559f57', '#66ad5f', '#7dbb6b'][i % 3]; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
  hill(304, 7, 8, 3, '#8ccb6c'); for (let i = 0; i < 90; i++) { g.fillStyle = ['#ffffff', '#f7a8c6', '#ffe08a'][i % 3]; g.beginPath(); g.arc(r() * w, 316 + r() * 150, 2.5 + r() * 2.5, 0, 7); g.fill(); }
}) }));

// ---- peças ----
const TOP0 = 5.75, TS = 4.0 + TOP0 - 2.95; // janelas do alto: peitoril e começo do arco
function archPath<T extends THREE.Path>(s: T, w: number, y0: number, sp: number) { s.moveTo(-w / 2, y0); s.lineTo(-w / 2, sp); s.absarc(0, sp, w / 2, PI, 0, true); s.lineTo(w / 2, y0); s.closePath(); return s; }
const stoneUV = (g: Geo, x = 0) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, (p.getX(i) + x) / WU, p.getY(i) / WV); return g; };
function shell(b: Build, flat: Build) {
  const s = new THREE.Shape([[-SPAN, 0], [SPAN, 0], [SPAN, HIGH], [-SPAN, HIGH]].map(p => new THREE.Vector2(p[0], p[1])));
  for (const x of WIN) for (const [y0, sp] of [[Y0, SP], [TOP0, TS]]) { const h = new THREE.Path(); h.moveTo(x - W / 2, y0); h.lineTo(x - W / 2, sp); h.absarc(x, sp, W / 2, PI, 0, true); h.lineTo(x + W / 2, y0); s.holes.push(h); }
  flat.add(M.wall(), stoneUV(new THREE.ShapeGeometry(s, 9)), [0, 0, WALL]);
  flat.add(outside(), new THREE.PlaneGeometry(8.2, 4.1), [-3.275, 1.45, -4.8]);
  flat.add(M.floor(), floorSheet(-SPAN, KX, WALL, 34, 4.36));
  // rodapé de pedra e cornija com mãozinhas; a cornija e o que vem acima só aparecem com a tela em pé
  const t = M.trim(); b.add(t, box(KX + SPAN, .2, .12, .035), [(KX - SPAN) / 2, .1, WALL + .06]); b.add(t, box(KX + SPAN, .06, .16, .025), [(KX - SPAN) / 2, .22, WALL + .07]);
  b.add(t, box(SPAN * 2, .16, .34, .04), [0, 4.92, WALL + .17]); b.add(t, box(SPAN * 2, .1, .24, .03), [0, 4.8, WALL + .12]);
  b.mini = true; for (let x = -8.6; x < 8.6; x += .663) if (Math.abs(x - 4.75) > .5) b.add(t, box(.2, .24, .2, .05), [x, 4.64, WALL + .1]); b.mini = false;
}
/** Janela em arco: vão de pedra, vitral em cima e vidro transparente embaixo. `high` = a do alto, toda de vitral. */
function windowAt(b: Build, soft: Build, flat: Build, x: number, i: number, high = false) {
  const t = M.trim(), y0 = high ? TOP0 : Y0, sp = high ? TS : SP, H = sp + W / 2 - y0, D = .3, zf = WALL - .24;
  // vão com espessura: sobe pela esquerda, faz o arco e desce
  const o: number[][] = [[-W / 2, y0]]; for (let k = 0; k <= 12; k++) { const a = PI - k / 12 * PI; o.push([Math.cos(a) * W / 2, sp + Math.sin(a) * W / 2]); } o.push([W / 2, y0]);
  const j = new THREE.PlaneGeometry(1, 1, o.length - 1, 1), p = j.attributes.position; let d = 0;
  for (let k = 0; k < o.length; k++) { if (k) d += Math.hypot(o[k][0] - o[k - 1][0], o[k][1] - o[k - 1][1]); for (const r of [0, 1]) { const q = r * o.length + k; p.setXYZ(q, o[k][0], o[k][1], r ? WALL - D : WALL); j.attributes.uv.setXY(q, r * .11 + .05, d / WV); } }
  j.computeVertexNormals(); flat.add(M.wall(), j, [x, 0, 0]);
  // aduelas do arco e pedras das laterais, compridas e curtas
  b.mini = true; const tone = [C.trim, '#f6dfd0', '#fdf2e6']; for (let k = 0; k < 9; k++) { const a = PI * (k + .5) / 9, R = W / 2 + .1, top = k === 4; b.add(mat.clay(tone[(k + i) % 3]), box(top ? .3 : .275, top ? .3 : .22, top ? .17 : .12, .03), [x + Math.cos(a) * (R + (top ? .03 : 0)), sp + Math.sin(a) * (R + (top ? .03 : 0)), WALL + .04], [0, 0, a - PI / 2]); }
  const n = 5, h = (sp - y0) / n; for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const w = k % 2 ? .19 : .28; b.add(mat.clay(tone[(k + i) % 3]), box(w, h - .012, .12, .03), [x + s * (W / 2 - .01 + w / 2), y0 + (k + .5) * h, WALL + .04]); } b.mini = false;
  b.add(t, box(W + .66, .13, D + .24, .035), [x, y0 - .06, WALL - .02]); b.add(t, box(W + .44, .09, .1, .03), [x, y0 - .16, WALL + .05]);
  // vitral
  const g = archPath(new THREE.Shape(), W, y0, sp); if (!high) g.holes.push(new THREE.Path([[-CLEAR.x, Y0 + CLEAR.y0], [-CLEAR.x, Y0 + CLEAR.y1], [CLEAR.x, Y0 + CLEAR.y1], [CLEAR.x, Y0 + CLEAR.y0]].map(q => new THREE.Vector2(q[0], q[1]))));
  const v = new THREE.ShapeGeometry(g, 12), q = v.attributes.position; for (let k = 0; k < q.count; k++) v.attributes.uv.setXY(k, (i + clamp(q.getX(k) / W + .5, .004, .996)) * .333, (q.getY(k) - y0) / H); flat.add(M.glassArt(), v, [x, 0, zf]);
  if (high) return;
  // caixilho dourado em volta do vidro transparente
  const G = M.gold(), cy = Y0 + (CLEAR.y0 + CLEAR.y1) / 2, ch = CLEAR.y1 - CLEAR.y0, bar = (w: number, hh: number, px: number, py: number) => b.add(G, box(w, hh, .05, .012), [x + px, py, zf + .015]); b.mini = true;
  for (const s of [-1, 1]) { bar(.045, ch, s * CLEAR.x, cy); bar(CLEAR.x * 2 + .045, .045, 0, cy + s * ch / 2); } bar(.035, ch, 0, cy); b.mini = false;
  soft.add(M.glass(), new THREE.PlaneGeometry(CLEAR.x * 2, ch), [x, cy, zf - .01]);
}

/** Rosa: miolo e pétalas em conchas que se abrem, viradas para cima. */
function rose(b: Build, p: R3, s: number, c: string, tilt: R3 = [.5, 0, 0]) {
  const was = b.mini; b.mini = true; const dark = mat.paint(new THREE.Color(c).multiplyScalar(.82).getStyle(), .85), m = mat.paint(c, .85), l = mat.paint(new THREE.Color(c).lerp(new THREE.Color('#fff'), .22).getStyle(), .85), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], tilt[1], tilt[2])), M4 = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), q, new THREE.Vector3(s, s, s));
  const put = (k: THREE.Material, g: Geo) => b.add(k, g.applyMatrix4(M4)); put(dark, ball(.42, 7, 5).scale(1, 1.05, 1).translate(0, .16, 0));
  for (const [n, r, y, o, k, L] of [[3, .3, .1, .4, m, 1.25], [5, .5, -.06, 0, l, 1.1]] as const) for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + o; put(k, new THREE.SphereGeometry(.5, 5, 4).scale(.86, L * .8, .34).rotateX(k === l ? .62 : .24).translate(0, y, r).rotateY(a)); }
  b.mini = was;
}
function tables(b: Build) {
  const G = M.gold(), foot = mat.clay('#f7e8da');
  TABLE_X.forEach((x, i) => {
    // toalha: tampo liso, borda macia e barra ondulada com viés colorido
    const S = 48, ring: [number, number, number][] = [[0, 0, 0], [.4, 0, 0], [.8, 0, 0], [.838, -.008, 0], [.856, -.035, .1], [.868, -.12, .55], [.884, -.215, 1], [.888, -.262, 1.05]], cloth = (a: number, z: number) => {
      const P: number[] = [], U: number[] = [], I: number[] = [], n = z - a + 1; for (let k = 0; k <= S; k++) for (let j = a; j <= z; j++) { const t = k / S * PI * 2, [r, y, f] = ring[j], w = Math.cos(t * 12), R = r + f * .022 * w; P.push(Math.sin(t) * R, y - f * .018 * (1 - w), Math.cos(t) * R); U.push(Math.sin(t) * r / 1.2, Math.cos(t) * r / 1.2 + y); }
      for (let k = 0; k < S; k++) for (let j = 0; j < n - 1; j++) { const q = k * n + j, e = q + n; I.push(q, q + 1, e + 1, q, e + 1, e); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); weldNormals(g); return g;
    };
    b.add(mat.cloth(C.cloth, 3), cloth(0, 6), [x, TABLE_H, TABLE_Z]); b.add(mat.cloth([C.plum, C.rose, C.gold][i], 3), cloth(6, 7), [x, TABLE_H, TABLE_Z]);
    b.add(foot, coin(.8, .05, .015, 30, true), [x, TABLE_H - .07, TABLE_Z]);
    // pé torneado de pedra com anéis dourados
    b.add(foot, lathe([[0, 0], [.42, 0], [.43, .05], [.38, .1], [.2, .15], [.12, .22], [.13, .27], [.18, .36], [.17, .44], [.1, .54], [.12, .6], [.24, .7], [0, .7]], 20), [x, .02, TABLE_Z]);
    for (const [r, y] of [[.128, .25], [.11, .575]]) b.add(G, new THREE.TorusGeometry(r, .026, 6, 18), [x, y, TABLE_Z], [PI / 2, 0, 0]);
    // cálice com uma rosa, atrás e à direita
    const v: R3 = [x + .6, TABLE_H, TABLE_Z - .32], c = [C.rose, '#f6c4d6', C.plum][i]; b.add(G, lathe([[0, 0], [.06, 0], [.062, .012], [.02, .03], [.018, .06], [.05, .085], [.066, .125], [.062, .165], [.052, .16], [.045, .12], [0, .11]], 14), v); b.mini = true;
    b.add(mat.leaf('#5f9c50'), tube([[0, .1, 0], [.012, .2, .01], [0, .28, .02]], .009, 3, 4), v); for (const s of [-1, 1]) b.add(mat.leaf('#5f9c50'), ball(1, 6, 4), [v[0] + s * .055, .97 + s * .015, v[2] + .01], [0, 0, s * .6], [.05, .013, .028]);
    rose(b, [v[0], 1.115, v[2] + .025], .088, c, [.6, 0, 0]); b.mini = false;
  });
}
/** Cadeira de trono: moldura dourada, encosto alto estofado e uma coroinha no topo. */
function chairs(b: Build) {
  const G = M.gold(), red = mat.cloth('#cd668f', 3), dark = mat.cloth('#b04f7a', 3);
  const back = (w: number, y0: number, y1: number, top: number) => { const s = new THREE.Shape(); s.moveTo(-w, y0); s.lineTo(-w * 1.06, y1); s.bezierCurveTo(-w * .8, y1 + top * .1, -w * .62, y1 + top, 0, y1 + top); s.bezierCurveTo(w * .62, y1 + top, w * .8, y1 + top * .1, w * 1.06, y1); s.lineTo(w, y0); return s; };
  for (const x of TABLE_X) {
    const z = CHAIR_Z, by = SEAT_H - .1, bz = z - .37, T = -.1, at = (px: number, py: number, pz: number): R3 => [x + px, by + py * Math.cos(T) - pz * Math.sin(T), bz + py * Math.sin(T) + pz * Math.cos(T)];
    b.add(G, box(.84, .11, .76, .035), [x, SEAT_H - .125, z]); b.add(red, wobble(ball(1, 18, 10), .02, 2, x), [x, SEAT_H - .055, z + .03], [0, 0, 0], [.385, .062, .355]);
    b.mini = true; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(G, lathe([[0, 0], [.04, 0], [.052, .03], [.03, .07], [.034, .14], [.055, .22], [.05, .27], [.035, .29], [.045, .33], [0, .33]], 9), [x + sx * .345, 0, z + sz * .3]); b.mini = false;
    b.add(G, new THREE.ExtrudeGeometry(back(.385, 0, .98, .3), { depth: .06, bevelEnabled: true, bevelSize: .018, bevelThickness: .016, bevelSegments: 2, curveSegments: 8 }), [x, by, bz], [T, 0, 0]);
    b.add(red, new THREE.ExtrudeGeometry(back(.295, .12, .93, .22), { depth: .03, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 2, curveSegments: 8 }), at(0, 0, .07), [T, 0, 0]);
    for (const [px, py] of [[-.14, .92], [.14, .92], [0, .74], [-.14, .56], [.14, .56]]) b.add(dark, ball(.024, 7, 4), at(px, py, .126), [T, 0, 0], [1, 1, .5]);
    for (const s of [-1, 1]) { b.add(G, ball(.062, 10, 7), at(s * .4, 1.06, .03)); b.add(G, coin(.045, .05, .012, 10, true), at(s * .4, .98, .03)); }
    // coroa
    for (const [a, h] of [[-.115, .1], [0, .14], [.115, .1]]) { b.add(G, new THREE.ConeGeometry(.066, h, 8), at(a, 1.31 + h / 2, .03), [T, 0, 0], [1, 1, .55]); b.add(mat.paint(a ? C.lilac : C.rose, .5), ball(.032, 8, 6), at(a, 1.33 + h, .03)); }
  }
}
/** Armadura baixinha e sorridente, segurando uma rosa. */
function armor(b: Build, x: number, z: number) {
  const S = mat.iron('#ccd1e0'), D = mat.iron('#a9b0c6'), G = M.gold(), ink = mat.paint('#3b3350', .5), P: R3 = [x, .2, z], at = (a: number, y: number, c: number): R3 => [P[0] + a, P[1] + y, P[2] + c];
  b.add(M.trim(), box(.96, .13, .84, .035), [x, .065, z]); b.add(M.trim(), box(.82, .08, .7, .03), [x, .16, z]);
  for (const s of [-1, 1]) {
    b.add(S, ball(1, 12, 8), at(s * .15, .05, .06), [0, s * .2, 0], [.12, .085, .17]); b.add(S, lathe([[.1, .04], [.115, .14], [.1, .26], [.12, .34], [.1, .42]], 12), at(s * .14, 0, 0)); b.add(G, new THREE.TorusGeometry(.105, .018, 5, 14), at(s * .14, .25, 0), [PI / 2, 0, 0]);
    b.add(S, ball(1, 12, 8), at(s * .335, .81, 0), [0, 0, s * -.35], [.135, .12, .14]); b.add(G, new THREE.TorusGeometry(.118, .015, 5, 14), at(s * .345, .765, 0), [PI / 2, s * -.35, 0]);
  }
  // braços: um na cintura, o outro com a flor
  b.add(D, tube([[-.36, .76, 0], [-.44, .6, .04], [-.33, .48, .16]], .062, 7, 8), P); b.add(S, ball(.082, 9, 7), at(-.32, .48, .18)); b.add(D, tube([[.36, .76, 0], [.44, .6, .06], [.36, .56, .22]], .062, 7, 8), P); b.add(S, ball(.085, 9, 7), at(.34, .57, .25));
  // saia, peito, cinto e coração
  b.add(D, lathe([[.27, .33], [.275, .36], [.22, .5], [0, .5]], 18), P); b.add(S, lathe([[.2, .46], [.23, .52], [.3, .68], [.29, .8], [.2, .9], [.12, .93], [0, .93]], 20), P, [0, 0, 0], [1, 1, .84]); b.add(G, new THREE.TorusGeometry(.222, .028, 6, 20), at(0, .49, 0), [PI / 2, 0, 0], [1, .9, 1]);
  const h = new THREE.Shape(); h.moveTo(0, -.09); h.bezierCurveTo(-.16, .01, -.09, .12, 0, .045); h.bezierCurveTo(.09, .12, .16, .01, 0, -.09); b.add(mat.enamel(C.rose), new THREE.ExtrudeGeometry(h, { depth: .02, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 6 }), at(0, .72, .232), [-.06, 0, 0]);
  // elmo redondo, com carinha
  const H = 1.17; b.add(S, ball(1, 18, 11), at(0, H, 0), [0, 0, 0], [.29, .28, .28]); b.add(G, new THREE.TorusGeometry(.2, .03, 6, 20), at(0, H - .22, 0), [PI / 2, 0, 0]); b.add(G, tube([[0, .02, .285], [0, .17, .235], [0, .285, .08], [0, .3, -.06], [0, .2, -.215]], .026, 12, 6), at(0, H, 0));
  b.add(G, new THREE.TorusGeometry(.291, .017, 5, 26), at(0, H + .075, 0), [PI / 2 - .12, 0, 0], [1, .98, 1]); b.mini = true;
  for (const s of [-1, 1]) { b.add(ink, ball(1, 10, 8), at(s * .105, H - .015, .262), [0, s * .38, 0], [.034, .05, .02]); b.add(mat.paint('#ffffff', .4), ball(.013, 6, 5), at(s * .105 + .012, H + .006, .282)); b.add(mat.paint('#f2a0bd', .8), ball(1, 9, 6), at(s * .172, H - .085, .212), [0, s * .7, 0], [.038, .026, .012]); b.add(G, coin(.055, .04, .012, 12, true), at(s * .27, H + .02, 0), [0, 0, -s * PI / 2]); }
  b.add(ink, tube([[-.055, -.095, .264], [-.028, -.118, .262], [0, -.125, .262], [.028, -.118, .262], [.055, -.095, .264]], .0095, 8, 5), at(0, H, 0)); b.mini = false;
  // penacho e rosa
  b.add(mat.cloth(C.rose, 3), wobble(tube([[0, .26, -.02], [0, .42, -.04], [0, .5, -.15], [0, .42, -.29], [0, .26, -.36]], t => mix(.05, .1, Math.sin(Math.min(1, t * 1.15) * PI * .8)) * (t > .9 ? .6 : 1), 12, 9), .03, 9), at(0, H, 0));
  b.add(mat.leaf('#5f9c50'), tube([[.34, .45, .27], [.35, .62, .29], [.37, .8, .28]], .013, 5, 5), P); b.add(mat.leaf('#5f9c50'), ball(1, 6, 4), at(.42, .7, .29), [0, 0, .5], [.07, .016, .035]); rose(b, at(.375, .84, .29), .115, '#e34a7c', [.5, 0, -.1]);
}
/** Vaso de rosas em cima de uma coluninha. */
function roses(b: Build, x: number, z: number, seed: number, vase: string) {
  const r = rng(seed), leaf = mat.leaf('#5a9850'), t = M.trim(); b.add(t, box(.56, .1, .5, .03), [x, .05, z]); b.add(t, lathe([[.2, .1], [.21, .13], [.165, .17], [.155, .42], [.2, .46], [0, .46]], 16), [x, 0, z]); b.add(t, box(.5, .07, .46, .025), [x, .49, z]);
  b.add(mat.ceramic(vase, .5), lathe([[0, 0], [.1, 0], [.11, .02], [.08, .05], [.17, .14], [.2, .24], [.17, .34], [.13, .38], [.165, .43], [.145, .42], [.11, .37]], 20), [x, .525, z]); b.add(M.gold(), new THREE.TorusGeometry(.135, .018, 5, 18), [x, .905, z], [PI / 2, 0, 0]);
  b.add(leaf, wobble(ball(1, 14, 9), .16, 3, seed), [x, 1.05, z], [0, 0, 0], [.27, .17, .22]);
  const cols = ['#e34a7c', '#f59ebc', '#e8628f', '#fbd9e3', '#a566c4']; for (let i = 0; i < 9; i++) { const ring = i < 6, a = ring ? i / 6 * PI * 2 + .3 : (i - 6) / 3 * PI * 2 + .9, q = ring ? .25 : .11, y = ring ? 1.07 : 1.2; rose(b, [x + Math.sin(a) * q, y + r() * .04, z + Math.cos(a) * q * .85], .1 + r() * .015, cols[i % 5], [Math.cos(a) * (ring ? .95 : .35) + .15, 0, -Math.sin(a) * (ring ? .95 : .35)]); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .1; b.add(leaf, ball(1, 6, 4), [x + Math.sin(a) * .3, .97, z + Math.cos(a) * .25], [.4 * Math.cos(a), a, -.4 * Math.sin(a)], [.06, .015, .1]); }
}
const flameGeo = () => { const g = lathe([[0, 0], [.034, .02], [.043, .055], [.034, .1], [.016, .15], [0, .19]], 8), p = g.attributes.position, s = new Float32Array(p.count), A = new THREE.Color('#ffdf7c'), B = new THREE.Color('#ff8a2a'); for (let i = 0; i < p.count; i++) s[i] = (p.getY(i) / .19) ** 2; g.setAttribute('sway', new THREE.BufferAttribute(s, 1)); return paint(g, (_x, y, _z, _n, c) => c.copy(A).lerp(B, clamp(y / .19 * 1.3 - .3, 0, 1))); };
/** Lustre: aro dourado com oito velas, correntes até uma bolinha e o cabo até o teto. */
function chandelier(b: Build, fire: Geo[], x: number, y: number, z: number, R: number) {
  const G = M.gold(), wax = mat.paint('#fff4dc', .8); b.add(G, new THREE.TorusGeometry(R, .034, 6, 32), [x, y, z], [PI / 2, 0, 0], [1, 1, 1.5]); b.add(G, new THREE.TorusGeometry(R * .42, .022, 6, 24), [x, y + .36, z], [PI / 2, 0, 0]);
  b.mini = true; for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * PI * 2, c = Math.cos(a) * R, s = Math.sin(a) * R; b.add(G, lathe([[0, -.05], [.03, -.045], [.05, 0], [.085, .045], [.075, .05], [0, .04]], 10), [x + c, y + .03, z + s]); b.add(wax, coin(.042, .19, .014, 10, true), [x + c, y + .07, z + s]);
    fire.push(flameGeo().translate(x + c, y + .27, z + s)); if (i % 2) { b.add(G, tube([[c, .02, s], [c * .7, .16, s * .7], [c * .42, .36, s * .42], [c * .1, .8, s * .1], [0, .9, 0]], .014, 9, 4), [x, y, z]); b.add(mat.enamel(C.rose), ball(.04, 8, 6), [x + c, y - .06, z + s]); }
  }
  b.mini = false; b.add(G, ball(.075, 12, 8), [x, y + .92, z]); b.add(G, new THREE.CylinderGeometry(.016, .016, 20, 6, 1, true), [x, y + 10.9, z]);
}
/** Estandarte com ponta, preso numa vara dourada. */
function banner(b: Build, l: Geo[], x: number, y: number, w: number, h: number, i: number) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 10), p = g.attributes.position, s = new Float32Array(p.count), z = WALL + .13, G = M.gold(), tip = w * .42;
  for (let k = 0; k < p.count; k++) { const u = p.getX(k), t = .5 - p.getY(k); s[k] = t ** 1.3; p.setXYZ(k, x + u * w, y - t * (h - tip * Math.abs(u) * 2), z + .012 * Math.sin(u * 11 + x)); g.attributes.uv.setXY(k, (i + .5 + u * .985) / 3, 1 - t); }
  g.computeVertexNormals(); g.setAttribute('sway', new THREE.BufferAttribute(s, 1)); l.push(g);
  b.add(G, tube([[-w / 2 - .09, 0, 0], [w / 2 + .09, 0, 0]], .026, 1, 8), [x, y + .012, z]); for (const e of [-1, 1]) { b.add(G, ball(.05, 9, 7), [x + e * (w / 2 + .1), y + .012, z]); b.add(G, box(.04, .04, .14, .01), [x + e * (w / 2 + .03), y + .012, WALL + .07]); }
}
/** Bandeirinhas em barriga, no alto: só com a tela em pé. */
function pennants(b: Build, soft: Build) {
  b.mini = true;
  const z = WALL + .2, L = -7.9, y = 9.3, at = (t: number): R3 => [L + t * 2.65, y - .5 * 4 * (t % 1) * (1 - t % 1), z], cs = ['#7b4aa4', '#de6093', '#e3b04e', '#fbeedd'];
  for (let k = 0; k < 4; k++) { b.add(mat.paint('#b98a4a'), tube([0, .2, .4, .6, .8, .999].map(t => at(k + t)), .014, 12, 4), [0, 0, 0]); b.add(M.gold(), ball(.07, 9, 7), at(k)); for (let i = 0; i < 6; i++) { const p = at(k + (i + .5) / 6), s = new THREE.Shape([[-.17, 0], [0, -.42], [.17, 0]].map(q => new THREE.Vector2(q[0], q[1]))); soft.add(mat.paint(cs[(i + k * 2) % 4], .95), new THREE.ShapeGeometry(s), [p[0], p[1], z + .012], [0, 0, (i - 2.5) * .12]); } }
  b.mini = false;
}

export const castelo: Room = {
  id: 'castelo', hearts: 56,
  sky: { bg: '#f0dcd2', sun: '#ffe8d0', sunPower: 2.9, ambient: .78, bench: '#fff0e0' },
  look: {
    id: 'castelo', cabinet: '#917cab', trim: C.trim, fridge: '#e3b2c1', tile: ['#ecd6e6', '#f6e7f0', '#dfc3dc', '#fbf4ee'], floor: ['#f5e9d8', '#c9b4da', '#d3c2b8'],
    stone: ['#ead9c8', '#d9c3b2', '#f6eadd', '#a58a86'], jars: ['#f6e6d2', '#e3b04e', '#de6093', '#8a68b4'],
  },
  build({ b, soft, flat, obj }) {
    const fire: Geo[] = [], cloth: Geo[] = [];
    shell(b, flat); WIN.forEach((x, i) => { windowAt(b, soft, flat, x, i); windowAt(b, soft, flat, x, (i + 1) % 3, true); });
    tables(b); chairs(b); armor(b, 1.78, -3.02); roses(b, -3.275, -3.08, 3, C.lilac); roses(b, -.625, -3.08, 8, '#f3dca6');
    chandelier(b, fire, -1.95, 3.0, -2.3, .56);
    banner(b, cloth, -4.6, 3.78, .74, 1.5, 0); banner(b, cloth, .8, 3.78, .68, 1.5, 1); banner(b, cloth, 1.88, 3.78, .68, 1.5, 2);
    [[-4.6, 0], [-1.95, 1], [.72, 2]].forEach(([x, i]) => banner(b, cloth, x, 8.2, .86, 2.7, i)); pennants(b, soft);
    // tapete comprido com borda dourada e franja
    const x0 = -5.9, x1 = 1.95, z0 = -2.62, z1 = .66, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, gold = mat.cloth('#e2b358', 3); b.mini = true; soft.add(M.rug(), floorSheet(x0, x1, z0, z1, 1.2), [0, .014, 0]);
    for (const [d, w] of [[.05, .12], [.24, .035]]) { for (const s of [-1, 1]) { b.add(gold, box(w, .016, z1 - z0 - d * 2 + w, .005), [mx + s * ((x1 - x0) / 2 - d), .013, mz]); b.add(gold, box(x1 - x0 - d * 2 + w, .016, w, .005), [mx, .013, mz + s * ((z1 - z0) / 2 - d)]); } }
    b.mini = false;
    // sombras de contato
    const sh = (x: number, z: number, r: number, k: number, y = .022) => { const c = contact(r, r, k); c.position.set(x, y, z); return c; };
    obj.add(fuse([...TABLE_X.flatMap(x => [sh(x, TABLE_Z, .7, .3), sh(x, CHAIR_Z, .54, .3)]), sh(1.78, -3.02, .6, .3, .006), sh(-3.275, -3.08, .4, .3, .006), sh(-.625, -3.08, .4, .3, .006)]));
    // luz dos vitrais no chão, na direção do sol: flor, coração e sol
    const kx = -SUN[0] / SUN[1], kz = -SUN[2] / SUN[1], art = lightArt(), H = 3.2;
    const spots = [-6.2, -3.55, -.9].map((x, i) => { const q = quad([x, .024, 2.5], [1.6, 0, 0], [kx * H * .55, 0, kz * H], art), uv = q.geometry.attributes.uv; for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k)) / 3); return q; }), lit = fuse(spots), tint = { k: 1 }; lit.onBeforeRender = q => { art.color.setScalar(tint.k * (q.getRenderTarget() ? 2.1 : 1.1)); }; obj.add(lit); // na qualidade leve a mistura já é na cor da tela
    // clarão morno das velas na parede
    obj.add(quad([-3.35, 2.3, WALL + .02], [2.8, 0, 0], [0, 2.2, 0], lightMat(.22, true)));
    const F = M.flame(), P = M.flag(), still = (l: Geo[], m: THREE.Material) => { const o = fuse(l.map(g => new THREE.Mesh(g, m))); o.userData.noShadow = m === F; o.castShadow = false; o.receiveShadow = m === P; obj.add(o); }; still(fire, F); still(cloth, P);
    return t => { F.userData.t.value = t; P.userData.t.value = t; tint.k = 1 + .09 * Math.sin(t * .9) + .03 * Math.sin(t * 2.3); };
  },
};
