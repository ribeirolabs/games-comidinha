import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T } from '../core/engine';
import { contact } from '../core/materials';
import { smoothNormals, tube } from '../core/shapes';
import { colorTex, drawTex, memo } from '../core/textures';
import { clamp, fbm, group, mix, noise3, PI, rng, smooth, smoothstep } from '../core/util';

/**
 * Água e arroz na panela. Todo movimento acontece nos shaders, a partir de poucos números:
 * setPour, setLevel, setTime, setDone e update só trocam uniforms, sem criar nada por quadro.
 * Origem do que vai na panela: centro do fundo interno.
 */
type Geo = THREE.BufferGeometry;
type U = Record<string, { value: unknown }>;
const share = (key: string, make: () => Geo) => memo('water:g:' + key, () => { const g = make(); g.userData.shared = true; return g; });
const plain = <M extends THREE.Mesh>(o: M, order: number): M => { o.castShadow = o.receiveShadow = false; o.userData.noShadow = true; o.renderOrder = order; o.frustumCulled = false; return o; };
/** disco em anéis, para ondular; raio 1 */
const round = (rings: number, seg: number, y: (x: number, z: number) => number = () => 0, R = 1) => {
  const p: number[] = [], ix: number[] = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const a = j / seg * PI * 2, x = Math.cos(a) * i / rings * R, z = -Math.sin(a) * i / rings * R; p.push(x, y(x, z), z); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; if (i) ix.push(a, b, a + 1); ix.push(b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); smoothNormals(g); return g;
};

// ---- medidas ----
const LEVEL = .5, WALL = (y: number) => y < .09 ? mix(.81, .872, clamp(y / .09, 0, 1)) : mix(.872, .892, clamp((y - .09) / .36, 0, 1));
const waterY = (k: number) => mix(.03, LEVEL, k);
/** Onde pôr a jarra para despejar, relativo à origem da panela (à esquerda, bico para a direita). */
export const POUR_JUG: [number, number, number] = [-.95, 1.0, -.05];

// ---- água ----
/** teia de luz da água, como no fundo de uma piscina */
const web = () => colorTex('water:teia', 256, 256, (u, v) => {
  const n = 6, X = u * n, Y = v * n; let a = 9, b = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = Math.floor(X) + i, cy = Math.floor(Y) + j, q = ((cx % n) + n) % n, w = ((cy % n) + n) % n;
    const d = Math.hypot(cx + .15 + .7 * noise3(q * 7.3 + 100, w * 5.1 + 100, 1) - X, cy + .15 + .7 * noise3(q * 3.7 + 100, w * 9.2 + 100, 5) - Y);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  const k = Math.pow(1 - smoothstep(0, .34, b - a), 2) * 120; return [k, k, k];
});
const OPAC = .68, BLUE = '#2f9fe4', time = { value: 0 };
type Kind = 'panela' | 'jarra' | 'tampa' | 'fio' | 'gota';
const VERT: Record<Kind, string> = {
  panela: 'transformed.y += wave(position.xz * uR).x;',
  // a água da jarra é a coluna embaixo de um plano que fica sempre na horizontal
  jarra: `float jy = position.y * jh(position.xz * .37); transformed = vec3(position.x * jr(jy), jy, position.z * jr(jy));`,
  tampa: `float jy = jh(position.xz * .37); transformed = vec3(position.x * jr(jy), jy, position.z * jr(jy));`,
  fio: '', gota: '',
};
function waterMat(kind: Kind, u: U, opacity: number, color = BLUE) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: .07, transparent: true, opacity, depthWrite: false, envMapIntensity: kind === 'tampa' ? .7 : 1.5, side: kind === 'tampa' ? THREE.DoubleSide : THREE.FrontSide });
  const teia = web(); m.forceSinglePass = true; m.customProgramCacheKey = () => 'water:' + kind;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uT: time, uWeb: { value: teia } });
    const head = `uniform float uT; varying vec3 vP; varying float vS;
      ${kind === 'panela' ? `uniform float uR, uAmp, uHit, uBoil;
        // altura e inclinação: ondinhas cruzadas, anéis de onde o fio cai e fervura
        vec3 wave(vec2 p) {
          vec3 h = vec3(0.); vec2 d; float a, q;
          d = vec2(7.1, 3.2); a = dot(p, d) + uT * 2.1; q = .0032 * uAmp; h += q * vec3(sin(a), cos(a) * d);
          d = vec2(-4.3, 8.4); a = dot(p, d) + uT * 2.6; q = .0028 * uAmp; h += q * vec3(sin(a), cos(a) * d);
          d = vec2(-9.7, -6.1); a = dot(p, d) + uT * 3.1; q = .0018 * uAmp; h += q * vec3(sin(a), cos(a) * d);
          vec2 e = p - vec2(-.13, -.05); float l = max(length(e), .03); a = l * 30. - uT * 15.; q = .011 * uHit * exp(-l * 1.9); h += q * vec3(sin(a), cos(a) * 30. * e / l);
          d = vec2(15., 9.); a = dot(p, d) + sin(p.y * 11. + uT * 5.) * 1.4 + uT * 8.; q = .0055 * uBoil; h += q * vec3(sin(a), cos(a) * d);
          d = vec2(-11., 17.); a = dot(p, d) + sin(p.x * 13. - uT * 6.) * 1.4 - uT * 7.; h += q * vec3(sin(a), cos(a) * d);
          return h;
        }` : ''}
      ${kind === 'jarra' || kind === 'tampa' ? `uniform vec3 uPl;
        float jr(float y) { return .375 - .03 * y - .035 * y * y - .06 * pow(max(0., 1. - y * 9.), 2.); }
        float jh(vec2 p) { return clamp(uPl.y + p.x * uPl.x + uPl.z * .012 * sin(p.x * 14. + uT * 9.) * cos(p.y * 11. + uT * 7.), .05, 1.07); }` : ''}
      ${kind === 'fio' ? `uniform vec4 uA; uniform vec4 uB; uniform float uW;
        // caminho: de dentro da jarra ao bico, e daí uma queda em arco
        vec2 way(float t) { float a = clamp(t / .14, 0., 1.), b = max(0., t - .14) / .86; return mix(uA.xy, uA.zw, a) + vec2(uB.x * b, (uB.y - uA.w) * mix(b * b, b, .12)); }` : ''}
      ${kind === 'gota' ? 'attribute vec4 aG; uniform vec4 uC;' : ''}`;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + head);
    if (kind === 'fio') s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `
        float ft = mix(uB.z, uB.w, uv.y), fa = uv.x * 6.2831853; vec2 fc = way(ft), fd = normalize(way(ft + .01) - way(ft - .01) + 1e-5);
        float cap = sqrt(clamp(uv.y * 9. + step(uB.z, .001), 0., 1.) * clamp((1. - uv.y) * 7. + step(.999, uB.w), 0., 1.));
        float ew = mix(.115, .058, smoothstep(.1, .55, ft)), et = mix(.028, .054, smoothstep(.1, .6, ft)), wb = 1. + .13 * sin(ft * 17. - uT * 21. + sin(fa) * .8) + .07 * sin(ft * 39. - uT * 34.);
        vec3 fn = vec3(-fd.y, fd.x, 0.); vec3 objectNormal = normalize(fn * cos(fa) / et + vec3(0., 0., sin(fa) / ew));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(fc, 0.) + (fn * cos(fa) * et + vec3(0., 0., sin(fa) * ew)) * cap * wb * uW;');
    else if (kind === 'gota') s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `
        float gt = fract(uT * (1.7 + aG.z) + aG.w); vec3 transformed = position * aG.y * uC.w * (1. - gt * gt);
        transformed += uC.xyz + vec3(cos(aG.x), 0., sin(aG.x)) * (.05 + gt * (.16 + aG.z * .3)) + vec3(0., 4. * gt * (1. - gt) * (.1 + aG.z * .22), 0.);`);
    else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT[kind]);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\nvP = transformed; vS = ${kind === 'fio' ? 'ft' : '0.'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uWeb; ${kind === 'panela' ? 'uniform float uMilk; uniform mat3 normalMatrix;' : ''}${head.replace(/attribute[^;]*;/g, '')}`)
      .replace('#include <map_fragment>', {
        panela: `vec2 wp = vP.xz * uR; float wr = length(vP.xz); vec3 wv = wave(wp);
          vec2 bend = vec2(sin(wp.y * 6.3 + uT * 1.1), sin(wp.x * 5.7 - uT * .9)) * .022 + wv.yz * .1;
          float w1 = texture2D(uWeb, wp * .34 + bend + uT * vec2(.012, .008)).r, w2 = texture2D(uWeb, wp.yx * .47 - bend * 1.3 - uT * vec2(.014, .019)).r;
          float lace = clamp(w1 * (.55 + w2) + w2 * .22, 0., 1.) * (1. - uMilk * .7);
          float foam = uHit * smoothstep(.2, .06, length(wp - vec2(-.13, -.05)) + .07 * w1);
          float lip = smoothstep(.955, .995, wr);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.1, .84, smoothstep(.4, 1., wr)), vec3(.82, .93, .96), uMilk);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), max(max(lace * .6, foam * .9), lip * .55));
          diffuseColor.a = clamp(diffuseColor.a * (1. + lace * .35 + foam * .8 + .12 * wr), 0., 1.);`,
        jarra: 'float lace = texture2D(uWeb, vec2(vP.x * .7 + uT * .02, vP.y * .55 - uT * .03)).r; diffuseColor.rgb = mix(diffuseColor.rgb * mix(.8, 1.15, vP.y), vec3(1.), lace * .07);',
        tampa: 'float lace = texture2D(uWeb, vP.xz * .7 + uT * .03).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .16 + lace * .15);',
        fio: 'float lace = texture2D(uWeb, vec2(vP.z * 2.2 + vS * .15, vS * .55 - uT * .9)).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .16 + lace * .6);',
        gota: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .45);',
      }[kind])
      .replace('#include <normal_fragment_maps>', kind === 'panela' ? 'normal = normalize(normalMatrix * vec3(-wv.y, 1., -wv.z));' : '')
      // o brilho fica opaco, e a borda vista de lado também: é o que faz parecer líquido
      .replace('#include <opaque_fragment>', `float fr = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5);
        diffuseColor.a = clamp(diffuseColor.a + dot(totalSpecular, vec3(.4)) ${kind === 'panela' ? '' : '+ fr * .35'}, 0., 1.)${kind === 'fio' ? ' * (1. - smoothstep(.9, 1., vS))' : ''};
        #include <opaque_fragment>`);
  };
  return m;
}
/** superfície da água na panela, usada vazia, enchendo e fervendo */
function surface() {
  const u = { uR: { value: .9 }, uAmp: { value: 1 }, uHit: { value: 0 }, uBoil: { value: 0 }, uMilk: { value: 0 } }, m = waterMat('panela', u, OPAC);
  const o = plain(new THREE.Mesh(share('sup', () => round(9, 40)), m), 2);
  /** um tantinho maior que a parede: a panela esconde a sobra e não fica fresta */
  const setY = (y: number) => { const r = WALL(y) + .008; o.position.y = y; o.scale.set(r, 1, r); u.uR.value = r; };
  setY(LEVEL); return { o, m, u, setY };
}
/** gotinhas pulando em volta de onde cai alguma coisa. c = centro e tamanho */
function drops(n: number, size: number) {
  const c = new THREE.Vector4(0, 0, 0, 0), g = share('gota' + n, () => new THREE.IcosahedronGeometry(1, 0)).clone(), r = rng(n), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([i / n * PI * 2 + r(), size * (.6 + r() * .7), r(), r()], i * 4);
  g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4));
  const o = plain(new THREE.InstancedMesh(g, waterMat('gota', { uC: { value: c } }, .85), n), 4), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) o.setMatrixAt(i, M);
  o.visible = false; return { o, c };
}

/** Água na panela. k=0 vazia, k=1 cheia. */
export function makePotWater(): { obj: THREE.Group; setLevel(k: number): void } {
  const s = surface(), obj = group(s.o); let last = 0, hot = 0, seen = 0;
  s.o.onBeforeRender = () => { // acalma sozinha quando para de encher
    time.value = T; const d = clamp(T - seen, 0, .1); seen = T; hot = Math.max(0, hot - d * 1.1); s.u.uHit.value = smoothstep(0, .7, hot); s.u.uAmp.value = 1 + hot * 1.6;
  };
  const setLevel = (k: number) => {
    k = clamp(k, 0, 1); if (k > last && k - last < .3) hot = 1; last = k;
    s.o.visible = k > .004; s.setY(waterY(k)); s.m.opacity = mix(.5, OPAC, smooth(k));
  };
  setLevel(0); return { obj, setLevel };
}

// ---- jarra ----
const JH = 1.13, PIV = .6, LIP = .455;
const jugR = (y: number) => .415 - .03 * y - .035 * y * y; // por fora
const FULL = .84, TILT = 1.43, N = 80;
/** Roteiro do despejo, calculado uma vez: inclinação, plano da água e quanto sobra na jarra. */
const script = () => memo('water:roteiro', () => {
  const xs: number[] = []; for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++) xs.push(.35 * Math.sqrt((i + .5) / 24) * Math.cos((j + .5) / 12 * PI));
  const vol = (t: number, d: number) => { let s = 0; for (const x of xs) s += clamp(d + x * t, .05, 1.07) - .05; return s / xs.length; };
  const th = new Float32Array(N + 1), d = new Float32Array(N + 1), v = new Float32Array(N + 1), v0 = vol(0, FULL); let on = 1, off = 0, prev = v0;
  for (let i = 0; i <= N; i++) {
    const k = i / N; th[i] = k < .8 ? mix(.58 * smoothstep(0, .24, k), TILT, smoothstep(.12, .74, k)) : TILT * (1 - smoothstep(.8, .98, k));
    const t = Math.tan(th[i]); let w = Math.min(prev, vol(t, 1.05 - .345 * t)) * (1 - smoothstep(.66, .78, k)); if (k >= .78) w = 0;
    if (w < v0 * .995) on = Math.min(on, k); if (w > v0 * .012) off = k;
    let a = -4, b = 2; for (let q = 0; q < 26; q++) { const m = (a + b) / 2; if (vol(t, m) < w) a = m; else b = m; }
    d[i] = b; v[i] = w / v0; prev = w;
  }
  return { th, d, v, on: on - .02, off };
});
const pick = (a: Float32Array, k: number) => { const x = clamp(k, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return mix(a[i], a[i + 1], x - i); };
/** Quanto a panela já encheu (0..1) quando a jarra está em setPour(k): use em makePotWater().setLevel. */
export const pourLevel = (k: number) => { const s = script(); return k <= s.on + .05 ? 0 : clamp(1 - pick(s.v, k - .05), 0, 1); };

/** Vidro: quase invisível de frente, mais azulado e firme nas bordas. */
const glass = () => memo('water:vidro', () => {
  const m = new THREE.MeshStandardMaterial({ color: '#a9dcec', roughness: .06, transparent: true, opacity: .07, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.8, vertexColors: true });
  m.forceSinglePass = true; m.customProgramCacheKey = () => 'water:vidro';
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if (!gl_FrontFacing && vColor.r < .9) discard; float fr = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2);
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(.5, .74, .8), fr * .8);
      diffuseColor.a = clamp(opacity + (1. - vColor.r) * .5 + fr * .62 * vColor.r + dot(totalSpecular, vec3(.5)), 0., .95);
      #include <opaque_fragment>`).replace('#include <color_fragment>', '');
  };
  return m;
});
const jugGeo = () => share('jarra', () => {
  /** bico: puxa a boca para +x */
  const beak = (g: Geo) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), q = Math.atan2(z, x), k = smoothstep(.72, JH, y) * Math.exp(-((q / .42) ** 2)); a.setXYZ(i, x + .125 * k, y + .035 * k, z * (1 - .12 * k)); } return g; };
  const tint = (g: Geo, k: number) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1 - k), 3)); g.deleteAttribute('uv'); return g; };
  const pts = [[.001, .012], [.3, .012], [.36, .02], [.395, .05]]; for (let i = 1; i <= 11; i++) { const y = .05 + (JH - .05) * i / 11; pts.push([jugR(y), y]); }
  const wall = beak(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 44, -PI / 2)); smoothNormals(wall);
  const rim = beak(new THREE.TorusGeometry(jugR(JH), .021, 7, 52).rotateX(PI / 2).translate(0, JH, 0)); smoothNormals(rim);
  const foot = new THREE.TorusGeometry(.355, .03, 7, 40).rotateX(PI / 2).translate(0, .034, 0);
  const hand = tube([[-.335, .96, 0], [-.45, 1.0, 0], [-.6, .93, 0], [-.645, .7, 0], [-.6, .44, 0], [-.48, .31, 0], [-.385, .3, 0]], t => .046 + .012 * Math.abs(t - .5), 26, 12); smoothNormals(hand);
  return mergeGeometries([tint(wall, 0), tint(rim, .85), tint(foot, .3), tint(hand, .8)])!;
});
/** Luz que atravessa a jarra e cai na bancada: sombra azulada com um miolo claro. */
function lightPool() {
  const map = drawTex('water:luz', 128, 128, (g, w) => {
    const b = (x: number, y: number, r: number, c: string, a: number) => { const q = g.createRadialGradient(x, y, 0, x, y, r); for (const [t, k] of [[0, 1], [.5, .72], [1, 0]]) q.addColorStop(t, `rgba(${c},${a * k})`); g.fillStyle = q; g.fillRect(0, 0, w, w); };
    b(64, 64, 62, '52,74,92', .62); b(68, 64, 30, '190,232,255', .75);
  });
  const m = memo('water:luzM', () => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const o = plain(new THREE.Mesh(share('luz', () => new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), m), 1);
  o.scale.set(2.1, 1, 1.05); o.position.set(.5, .008, -.48); o.rotation.y = PI / 4; return o;
}
/** Jarra de vidro com água. Em pé na bancada; bico para +x. */
export function makeJug(): { obj: THREE.Group; setPour(k: number): void } {
  const S = script(), obj = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(); tilt.position.y = PIV; body.position.y = -PIV; tilt.add(body);
  const pl = new THREE.Vector3(0, FULL, .25), uA = new THREE.Vector4(), uB = new THREE.Vector4(), uW = { value: 1 }, u = { uPl: { value: pl } };
  const side = share('coluna', () => {
    const p: number[] = [], n: number[] = [], ix: number[] = [], c = 36; for (let i = 0; i <= 8; i++) for (let j = 0; j <= c; j++) { const a = j / c * PI * 2; p.push(Math.cos(a), i / 8, Math.sin(a)); n.push(Math.cos(a), 0, Math.sin(a)); }
    for (let i = 0; i < 8; i++) for (let j = 0; j < c; j++) { const a = i * (c + 1) + j, b = a + c + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
  });
  const w = plain(new THREE.Mesh(side, waterMat('jarra', u, .74, '#0f9fdc')), 4), top = plain(new THREE.Mesh(share('tampa', () => round(6, 36)), waterMat('tampa', u, .78, '#1fa8e2')), 5), v = plain(new THREE.Mesh(jugGeo(), glass()), 6);
  body.add(w, top, v);
  const fio = plain(new THREE.Mesh(share('fio', () => new THREE.PlaneGeometry(1, 1, 12, 40)), waterMat('fio', { uA: { value: uA }, uB: { value: uB }, uW }, .82, '#18a4e4')), 5), sp = drops(14, .032);
  (fio.material as THREE.Material).side = THREE.DoubleSide; fio.visible = false;
  const shade = contact(.4, .4, .4), pool = lightPool(); obj.add(tilt, fio, sp.o, shade, pool);
  // no ar não há sombra de contato
  v.onBeforeRender = () => { time.value = T; shade.visible = pool.visible = obj.matrixWorld.elements[13] < .2 && !tilt.rotation.z; };
  const setPour = (k: number) => {
    k = clamp(k, 0, 1); const th = pick(S.th, k), left = pick(S.v, k), c = Math.cos(th), s = Math.sin(th);
    tilt.rotation.z = -th; pl.set(Math.tan(th), pick(S.d, k), .25 + 1.2 * smoothstep(0, .3, k)); w.visible = top.visible = left > .004;
    const a = clamp((k - S.on) / .07, 0, 1), b = clamp((k - S.off) / .06, 0, 1); fio.visible = a > 0 && b < 1; sp.o.visible = a >= 1 && b < 1;
    if (!fio.visible) return;
    const ax = .3, ay = JH - .06 - PIV, bx = LIP, by = JH + .03 - PIV, end = waterY(pourLevel(k)) - POUR_JUG[1];
    uA.set(ax * c + ay * s, PIV - ax * s + ay * c, bx * c + by * s, PIV - bx * s + by * c);
    uB.set(-.13 - POUR_JUG[0] - uA.z, end, b * b, mix(.1, 1, a * a)); // cai sempre no mesmo ponto da panela
    uW.value = Math.min(1, .55 + a * .5) * (1 - .35 * smoothstep(.6, 1, (k - S.on) / (S.off - S.on)));
    sp.c.set(-.13 - POUR_JUG[0], end + .01, 0, 1 - b);
  };
  setPour(0); return { obj, setPour };
}

// ---- arroz ----
const GRAINS = 900, RR = .85, GOLD = PI * (3 - Math.sqrt(5)), WET = .62;
const rawY = (x: number, z: number) => .055 + .055 * (1 - (x * x + z * z) / RR / RR) + (fbm(x * 4 + 7, z * 4 + 2, 3, 2) - .5) * .07;
/** monte pronto: alto no meio, fofo, com alguns furinhos por onde sai o vapor */
const HOLES = [[-.3, .22], [.26, .34], [.08, -.24], [-.48, -.22], [.52, -.12]];
const doneY = (x: number, z: number) => {
  const k = Math.min(1, Math.hypot(x, z) / RR); let y = .6 + .34 * Math.pow(1 - k ** 2.4, .8) + (fbm(x * 4.2 + 9, z * 4.2 + 4, 1, 2) - .5) * .17 * (1 - k ** 5);
  for (const [a, b] of HOLES) y -= .06 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / .0035); return y;
};
const RISE = 'smoothstep(.18, .97, uD)', DRY = '(1. - .13 * smoothstep(1.1, 2., uD))';
/** cru, pronto, tostado, carvão */
function riceMat(u: U, base: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: .62 }), k = base ? .8 : 1; m.customProgramCacheKey = () => 'water:arroz' + base;
  const c = [base ? '#a98a55' : '#fff0c4', '#fffdf6', '#86491f', '#20140f'].map(x => new THREE.Color(x).multiplyScalar(k)), blue = new THREE.Color('#4fa8cf');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uC: { value: c }, uBlue: { value: blue } });
    const head = 'uniform float uD, uBoil, uPh, uWy, uK; varying vec3 vTp;\n';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + head + (base ? 'attribute float aY;' : 'attribute vec4 aG;'))
      .replace('#include <begin_vertex>', base ? '#include <begin_vertex>' : `float gs = mix(.92, 1.06, ${RISE}) * (1. - .16 * smoothstep(1.1, 2., uD)), gk = clamp((uK - aG.w * .52) / .46, 0., 1.), gr = (1. - gk) * (9. + aG.z * 6.);
        vec3 transformed = position * gs * smoothstep(0., .06, gk + step(1., uK)); transformed.y *= .4; transformed.xy = mat2(cos(gr), sin(gr), -sin(gr), cos(gr)) * transformed.xy; transformed.y /= .4; // gira sem entortar o grão`)
      .replace('#include <project_vertex>', base ? `transformed.y = mix(position.y, aY * ${DRY}, ${RISE}) - (1. - smoothstep(.5, 1., uK)) * .13;
        vec4 wP = vec4(transformed, 1.); vTp = wP.xyz; vec4 mvPosition = modelViewMatrix * wP; gl_Position = projectionMatrix * mvPosition;`
        : `vec4 wP = instanceMatrix * vec4(transformed, 1.); float gz = aG.z * 6.283;
        wP.y += mix(aG.x, aG.y * ${DRY}, ${RISE});
        // na fervura os grãos dançam
        wP.xyz += uBoil * vec3(sin(uPh * 1.7 + gz * 3.), .9 + sin(uPh * 2.6 + gz * 5.), cos(uPh * 1.9 + gz * 4.)) * vec3(.009, .016, .009) * (1. - .5 * ${RISE});
        // queda: do alto até a água, e depois afunda devagar para o seu lugar
        if (uK < 1.) { float f = min(1., gk / .5), q = max(0., gk - .5) / .5; q = 1. - (1. - q) * (1. - q); vec3 org = vec3(instanceMatrix[3].x, aG.x, instanceMatrix[3].z), a0 = vec3(-.02 + sin(gz) * .13, 1.72 + cos(gz * 7.) * .06, cos(gz) * .13), a1 = vec3(mix(a0.xz, org.xz, .22), .5).xzy;
          wP.xyz += mix(mix(a0, a1, vec3(f, f * f, f)), org, q) - org; }
        vTp = wP.xyz; vec4 mvPosition = modelViewMatrix * wP; gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * wP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${head} uniform vec3 uC[4], uBlue;
        float th(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float tn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float nn = tn(vec3(vTp.xz * 4.5 + 7., 1.)) * .7 + tn(vec3(vTp.xz * 15. + 3., 4.)) * .3, bn = clamp((uD - 1.) * 2.3 - nn * .8 + .3 * smoothstep(.45, .85, length(vTp.xz)) * step(1.02, uD), 0., 1.) * smoothstep(1., 1.12, uD);
        vec3 rc = mix(uC[0], uC[1], smoothstep(.15, .9, uD)); rc = mix(rc, uC[2], smoothstep(0., .5, bn)); rc = mix(rc, uC[3], smoothstep(.35, .85, bn));
        diffuseColor.rgb *= rc; float wet = smoothstep(0., .5, uWy - vTp.y); diffuseColor.rgb = mix(diffuseColor.rgb, uBlue * (.35 + .65 * diffuseColor.g), wet * .2);`)
      // o arroz deixa passar luz: clareia a sombra e fica macio
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(.14, .34, smoothstep(.3, 1., uD)) * (1. - bn);');
  };
  return m;
}
/** Camada de arroz: grãos por cima de uma base. A mesma na queda e no cozimento, para a troca não aparecer. */
function riceBed() {
  const u = { uD: { value: 0 }, uBoil: { value: 0 }, uPh: { value: 0 }, uWy: { value: LEVEL }, uK: { value: 1 } };
  const base = share('base', () => { const g = round(11, 36, (x, z) => rawY(x, z) - .012, RR + .02), a = g.attributes.position, y = new Float32Array(a.count), q = round(11, 36, (x, z) => doneY(x, z) - .02, RR + .02); for (let i = 0; i < a.count; i++) y[i] = q.attributes.position.getY(i); g.setAttribute('aY', new THREE.BufferAttribute(y, 1)); g.setAttribute('normal', q.attributes.normal); return g; });
  const geo = share('grao', () => {
    // doze triângulos: dois anéis de três e as pontas rombudas
    const g = new THREE.BufferGeometry(), p = [1, 0, 0], ix: number[] = []; for (const x of [.62, -.62]) for (let j = 0; j < 3; j++) { const t = j / 3 * PI * 2 + (x < 0 ? .5 : 0); p.push(x, Math.cos(t), Math.sin(t)); } p.push(-1, 0, 0);
    for (let j = 0; j < 3; j++) { const a = 1 + j, b = 1 + (j + 1) % 3, c = a + 3, d = b + 3; ix.push(0, a, b, a, c, b, b, c, d, 7, d, c); }
    g.setIndex(ix); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((v, i) => i % 3 ? v : v * .5), 3));
    const a = new Float32Array(GRAINS * 4), r = rng(33), col = r; for (let i = 0; i < GRAINS; i++) { const k = Math.sqrt((i + .5) / GRAINS) * RR * .98, t = i * GOLD, x = Math.cos(t) * k, z = Math.sin(t) * k; a.set([rawY(x, z), doneY(x, z), r(), col()], i * 4); }
    g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); return g;
  });
  const o = plain(new THREE.InstancedMesh(geo, riceMat(u, false), GRAINS), 0), r = rng(8), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < GRAINS; i++) {
    const k = Math.sqrt((i + .5) / GRAINS) * RR * .98, t = i * GOLD, z = .053 * (.88 + r() * .28); p.set(Math.cos(t) * k, 0, Math.sin(t) * k); e.set((r() - .5) * .7, r() * PI * 2, (r() - .5) * 1.0);
    o.setMatrixAt(i, M.compose(p, q.setFromEuler(e), s.set(z, z * .4, z * .4))); const b = .84 + r() * .16; o.setColorAt(i, c.setRGB(b, b * .99, b * .97));
  }
  const b = plain(new THREE.Mesh(base, riceMat(u, true)), 0); o.receiveShadow = b.receiveShadow = true;
  return { obj: group(b, o), u };
}

/** Grãos caindo na água e afundando até virar a camada de makePotRice com done 0. */
export function makeRiceDrop(): { obj: THREE.Group; setTime(k: number): void } {
  const b = riceBed(), sp = drops(12, .03), obj = group(b.obj, sp.o);
  const ring = drawTex('water:anel', 128, 128, (g, w) => { for (const [r, a] of [[.44, .75], [.3, .5], [.17, .4]]) for (const l of [7, 3]) { g.strokeStyle = `rgba(255,255,255,${a * .6})`; g.lineWidth = l; g.beginPath(); g.arc(w / 2, w / 2, w * r, 0, 7); g.stroke(); } });
  const m = new THREE.MeshBasicMaterial({ map: ring, transparent: true, opacity: 0, depthWrite: false }), o = plain(new THREE.Mesh(share('luz', () => new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)), m), 3); o.position.y = LEVEL + .014; obj.add(o);
  const setTime = (k: number) => {
    k = clamp(k, 0, 1); b.u.uK.value = k; time.value = T; b.obj.visible = k > 0;
    const h = smoothstep(.2, .3, k) * (1 - smoothstep(.75, .95, k)); sp.o.visible = h > 0; sp.c.set(0, LEVEL + .01, 0, h);
    const q = clamp((k - .2) / .8, 0, 1); o.visible = q > 0 && q < 1; m.opacity = .8 * smoothstep(0, .15, q) * (1 - smoothstep(.45, 1, q)); o.scale.set(mix(.3, 1.55, q), 1, mix(.3, 1.55, q));
  };
  setTime(0); return { obj, setTime };
}

/** Bolhas da fervura: nascem no arroz, crescem subindo e estouram em cima. Um quadradinho cada. */
const BUB = 64;
function bubbles(u: U) {
  const map = drawTex('water:bolha', 64, 64, (g, w) => {
    const c = w / 2, q = g.createRadialGradient(c, c, 0, c, c, c * .92); q.addColorStop(0, 'rgba(225,246,255,.22)'); q.addColorStop(.68, 'rgba(225,246,255,.35)'); q.addColorStop(.86, 'rgba(255,255,255,.95)'); q.addColorStop(1, 'rgba(120,190,220,0)');
    g.fillStyle = q; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(c * .7, c * .62, 6, 4, -.7, 0, 7); g.fill();
  });
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }); m.customProgramCacheKey = () => 'water:bolha';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aG; uniform float uPh, uN, uWy, uLow; varying float vA;')
      .replace('#include <project_vertex>', `float bt = fract(uPh * (.16 + aG.w * .1) + aG.z), up = min(1., bt / .62), pop = smoothstep(.9, 1., bt), on = step(aG.w, uN);
        float bs = aG.y * mix(.35, 1., up) * (1. + pop * .5) * on; vA = smoothstep(0., .1, bt) * (1. - pop) * on;
        float ba = aG.x + sin(uPh * .5 + aG.z * 20.) * .05, br = instanceMatrix[3].x;
        vec4 mvPosition = modelViewMatrix * vec4(cos(ba) * br, mix(uLow, uWy + .02, up * up), sin(ba) * br, 1.); mvPosition.xy += position.xy * bs; mvPosition.z += .06; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vA;');
  };
  const g = share('bolhas', () => { const q = new THREE.PlaneGeometry(2, 2), r = rng(5), a = new Float32Array(BUB * 4); for (let i = 0; i < BUB; i++) a.set([r() * PI * 2, .03 + r() * r() * .065, r(), (i + .5) / BUB], i * 4); q.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); return q; });
  const o = plain(new THREE.InstancedMesh(g, m, BUB), 3), r = rng(6), M = new THREE.Matrix4(); for (let i = 0; i < BUB; i++) o.setMatrixAt(i, M.makeTranslation(i % 3 ? Math.sqrt(r()) * .74 : .7 + r() * .1, 0, 0)); return o;
}

/** Arroz cozinhando: 0 = grãos no fundo da água, 1 = fofo e sem água, 2 = queimado. */
export function makePotRice(): { obj: THREE.Group; setDone(v: number): void; update(dt: number, t: number): void } {
  const b = riceBed(), s = surface(), n = { uPh: b.u.uPh, uWy: b.u.uWy, uN: { value: 0 }, uLow: { value: .1 } }, bub = bubbles(n), obj = group(b.obj, s.o, bub); let boil = 0;
  s.o.onBeforeRender = () => { time.value = T; };
  const setDone = (v: number) => {
    v = clamp(v, 0, 2); const rise = smoothstep(.18, .97, v), wy = mix(LEVEL, WET - .16, smoothstep(.3, .75, v)), gone = smoothstep(.64, .86, v);
    boil = smoothstep(.03, .32, v) * (1 - smoothstep(.74, .95, v));
    b.u.uD.value = v; b.u.uBoil.value = boil; b.u.uWy.value = mix(wy, -.6, gone); s.setY(wy); s.o.visible = gone < 1; s.m.opacity = mix(OPAC, .5, smoothstep(0, .12, v)) * (1 - gone); s.u.uBoil.value = boil; s.u.uMilk.value = .5 * smoothstep(.25, .7, v);
    n.uN.value = boil; bub.visible = boil > .01; n.uLow.value = mix(.1, .5, rise); bub.position.y = gone * .16; // no fim borbulha por cima do arroz
  };
  setDone(0); return { obj, setDone, update(dt) { b.u.uPh.value += dt * (1.6 + 2.6 * boil); } };
}
