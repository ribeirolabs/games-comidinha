import * as THREE from 'three';
import { makeWorld, type World } from '../core/engine';
import { mat } from '../core/materials';
import { ball, rbox, tube } from '../core/shapes';
import { colorTex, drawTex, hex, memo, mixRGB, normalTex } from '../core/textures';
import { mesh, fbm, mix, PI, rng, smoothstep } from '../core/util';
import { cbox } from './leve';
import { makeOven } from './pizza';
import { makeBasket } from './fries';
import { GRIDDLE, makeGriddle } from './griddle';
import { makeKitchenMini, makePan, makePot, makeStove, BURNER, STOVE_Z, tileWall } from './props';
import { box, Build, drape, floorSheet, grain, HIGH, KX, M, plant, resetGrain, SPAN, SUN, WALL, wood } from './rooms/kit';
import { ROOMS } from './rooms';
import { roomKey, type Look, type RoomId } from './rooms/types';
import type { Salon } from './types';
export { CHAIR_Z, SEAT_H, TABLE_H, TABLE_X, TABLE_Z } from './rooms/kit';

/** O salão: a cozinha, igual em todos os restaurantes, mais o cenário de cada um (src/models/rooms). */
/** Escala da cozinha de preparo quando vista do salão. */
const KS = .26;
const floorTile = (look: Look) => memo('salon:tile' + look.id, () => {
    const N = 4, A = hex(look.floor[0]), B = hex(look.floor[1]), G = hex(look.floor[2]), edge = (u: number, v: number) => { const a = u * N % 1, b = v * N % 1; return Math.min(a, 1 - a, b, 1 - b); };
    const map = colorTex(roomKey(look.id, 'ladrilho'), 512, 512, (u, v) => { const i = Math.floor(u * N), j = Math.floor(v * N), n = fbm(u * 14 + i * 9, v * 14 + j * 5, 2, 3), k = .96 + ((i * 7 + j * 13) % 5) * .014 + (n - .5) * .12, p = (i + j) % 2 ? A : B; return mixRGB(G, [p[0] * k, p[1] * k, p[2] * k], smoothstep(.016, .035, edge(u, v))); });
    const nm = normalTex('ladrilho', 512, 512, 2, (u, v) => smoothstep(.01, .05, edge(u, v)) + fbm(u * 9, v * 9, 7, 2) * .12);
    return new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(.6, .6), roughness: .55 });
  })
/** Cozinha: igual em todos os restaurantes, só mudam as cores. */
function kitchen(b: Build, soft: Build, flat: Build, look: Look) {
  const Z = -2.85, D = 1.24, F = Z + D / 2, cab = mat.paint(look.cabinet, .62), brass = mat.brass(), cream = mat.enamel('#eee3cd'), trim = mat.paint(look.trim, .7), beam = look.beam ? mat.steel(look.beam, .5) : wood('mel');
  const az = tileWall(KX, SPAN, 0, 2.62, KS, look); flat.add(az.m, az.g, [0, 0, WALL + .03]); b.add(trim, box(SPAN - KX, .06, .09, .02), [(SPAN + KX) / 2, 2.64, WALL + .05]);
  // coluna que separa a cozinha, a soleira e o ladrilho
  b.add(beam, box(.2, HIGH, .18, .025), [KX, HIGH / 2, WALL + .09]); b.add(beam, box(.12, .03, 34, .012), [KX, .003, 13.4]);
  flat.add(floorTile(look), floorSheet(KX, SPAN, WALL, 34, 2.5));
  const KW = 3.99, RX = 2.76 + KW / 2, RW = 1.62, K = KS;
  // armários dos dois lados do fogão
  const cabinet = (x0: number, x1: number, n: number) => {
    const w = x1 - x0, cx = (x0 + x1) / 2; b.add(cab, box(w, .9, D - .1, .015), [cx, .57, Z - .03]); b.add(mat.paint('#3f4a42'), box(w, .14, D - .22, .01), [cx, .07, Z - .05]);
    for (let i = 0; i < n; i++) {
      const dw = w / n - .05, dx = x0 + (i + .5) * w / n, z = F - .07;
      b.add(cab, box(dw, .2, .05, .014), [dx, .885, z]); b.add(brass, ball(.032, 9, 6), [dx, .885, z + .055]);
      if (dw < .3) { b.add(cab, box(dw, .6, .05, .014), [dx, .46, z]); continue; }
      for (const s of [-1, 1]) { b.add(cab, box(.09, .6, .05, .012), [dx + s * (dw / 2 - .045), .46, z]); b.add(cab, box(dw, .09, .05, .012), [dx, .46 + s * .255, z]); }
      b.add(cab, box(dw - .1, .5, .02, .004), [dx, .46, z]); b.add(brass, ball(.032, 9, 6), [dx + (i % 2 ? -1 : 1) * (dw / 2 - .05), .62, z + .055]);
    }
  };
  cabinet(2.76, RX - RW / 2 - .01, 2); cabinet(RX + RW / 2 + .01, 6.75, 2);
  // bancada, azulejo, prateleira, fogão e utensílios: as mesmas peças da cozinha de preparo
  const mini = makeKitchenMini((KW + .04) / K, (F + .05 - WALL) / K - 3.3, look); mini.position.set(RX, 1.1, WALL + 3.3 * K); mini.scale.setScalar(K); mini.updateMatrixWorld(true);
  const addAll = (b: Build, o: THREE.Object3D) => o.traverseVisible(o => { const m = o as THREE.Mesh, k = m.material as THREE.Material; if (m.isMesh && !m.userData.noShadow && !k.transparent) b.add(k, m.geometry.clone().applyMatrix4(m.matrixWorld)); });
  addAll(b, mini);
  const cookers = { stove: new THREE.Group(), oven: new THREE.Group(), griddle: new THREE.Group() }; // fogão, forno de pizza ou chapa, conforme o que ela escolheu
  for (const k of ['stove', 'oven', 'griddle'] as const) { const c = makeCookerMini(k), q = new Build(); c.position.copy(mini.position); c.scale.copy(mini.scale); c.updateMatrixWorld(true); addAll(q, c); q.done(cookers[k]); }
  // forno embutido, embaixo do fogão
  const fz = F + .03; b.add(cream, box(RW, .93, D - .02, .03), [RX, .54, Z]);
  b.add(mat.paint('#3f4a42'), box(RW - .08, .1, D - .1, .01), [RX, .05, Z]);
  b.add(cream, box(RW - .1, .19, .05, .024), [RX, .93, fz]);
  b.add(cream, box(RW - .14, .6, .06, .03), [RX, .47, fz]); b.add(mat.paint('#4a3227', .3), box(1.0, .3, .02, .008), [RX, .46, fz + .025]);
  b.add(brass, tube([[-.66, 0, 0], [.66, 0, 0]], .022, 1, 8), [RX, .71, fz + .1]); for (const s of [-1, 1]) b.add(brass, box(.035, .035, .1, .01), [RX + s * .6, .71, fz + .05]);
  // luz morna do forno
  flat.add(memo('salon:oven', () => new THREE.MeshBasicMaterial({ map: drawTex('forno', 128, 64, (g, w, h) => { const q = g.createRadialGradient(w / 2, h, 4, w / 2, h * .9, w * .55); q.addColorStop(0, '#e79a4e'); q.addColorStop(.5, '#a65a2c'); q.addColorStop(1, '#4a2a1c'); g.fillStyle = q; g.fillRect(0, 0, w, h); }) })), new THREE.PlaneGeometry(.9, .22), [RX, .46, fz + .0365]);
  // pano de prato pendurado
  soft.add(memo('salon:towel', () => { const m = mat.cloth('#ffffff', 2).clone(); m.side = THREE.DoubleSide; m.map = drawTex('pano', 128, 128, (g, w, h) => { g.fillStyle = '#efe6d5'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(212,84,60,.6)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32 + 8, 0, 14, h); g.fillRect(0, i * 32 + 8, w, 14); } }); return m; }), drape(.34, .42, 2), [RX + .36, .735, fz + .135]);
  // coifa rebocada com viga
  const hood = new THREE.CylinderGeometry(.62, 1.24, 1.0, 4, 1).rotateY(PI / 4).toNonIndexed(); hood.computeVertexNormals();
  b.add(trim, grain(hood, 1, 1), [RX, 3.02, -3.05], [0, 0, 0], [1.02, 1, .66]); b.add(trim, box(.9, HIGH, .58, .02), [RX, 3.4 + HIGH / 2, -3.05]);
  b.add(beam, box(1.88, .15, 1.24, .025), [RX, 2.49, -2.97]);
  // geladeira arredondada
  const gx = 7.62, gc = mat.enamel(look.fridge); b.add(gc, rbox(1.3, 1.55, 1.05, .11, 2), [gx, .9, -2.95]); b.add(gc, rbox(1.3, .85, 1.05, .11, 2), [gx, 2.11, -2.95]); b.add(mat.paint('#4c4f48'), cbox(1.18, 2.3, .9, .03), [gx, 1.25, -2.98]);
  for (const [y, h] of [[1.3, .4], [1.95, .28]]) b.add(brass, tube([[0, -h / 2, 0], [0, -h / 2 + .03, .07], [0, h / 2 - .03, .07], [0, h / 2, 0]], .02, 10, 6), [gx - .48, y, -2.43]);
  plant(b, soft, gx + .1, -2.95, .6, 5, 13, 2.53, 1);
  return cookers;
}

/** Poeirinha que só aparece na luz. */
function dust() {
  const N = 34, r = rng(3), p = new Float32Array(N * 3), s = new Float32Array(N), g = new THREE.BufferGeometry();
  for (let i = 0; i < N; i++) { p[i * 3] = mix(-6.5, 3, r()); p[i * 3 + 1] = mix(.4, 3.2, r()); p[i * 3 + 2] = mix(-2.6, 2.4, r()); s[i] = r() * 6.28; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('ph', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, h: { value: 700 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float ph;uniform float t,h;varying float a;void main(){vec3 p=position;p.x+=sin(t*.13+ph)*.5;p.y+=sin(t*.17+ph*2.)*.35;p.z+=cos(t*.11+ph*3.)*.4;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(1.5,.022*h*projectionMatrix[1][1]/-v.z);a=.5+.5*sin(t*.6+ph*5.);}',
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.88,.66)*.22*a*(1.-smoothstep(0.,1.,d)),1.);}',
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 3; o.userData.noShadow = true;
  o.onBeforeRender = rr => { m.uniforms.h.value = rr.getRenderTarget()?.height ?? rr.domElement.height; };
  return { o, m };
}
/** O que fica no meio da bancada em miniatura: fogão com panelas, o forno de pizza ou a chapa do lanche com a cesta. */
function makeCookerMini(kind: 'stove' | 'oven' | 'griddle'): THREE.Group {
  const g = new THREE.Group(), put = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); g.add(o); };
  if (kind === 'oven') { const o = makeOven(); o.setFire(true); put(o.obj, 0, 0, -.35); } else if (kind === 'griddle') { const [x, z] = GRIDDLE.spots[1]; put(makeGriddle().obj, 0, 0, STOVE_Z); put(makeBasket(), x, GRIDDLE.fry + .07, z + STOVE_Z); put(mesh(new THREE.CircleGeometry(.9, 24).rotateX(-PI / 2), mat.paint('#dc9a30')), x, GRIDDLE.fry + .5, z + STOVE_Z); /* o óleo do preparo é transparente e não entra na miniatura */ } else { put(makeStove().obj, 0, 0, STOVE_Z); [makePan(), makePot(), makePot()].forEach((o, i) => put(o, BURNER[i][0], .2, BURNER[i][1] + STOVE_Z)); }
  return g;
}
export function makeSalon(id: RoomId = 'casa'): Salon {
  const room = ROOMS[id], obj = new THREE.Group(), b = new Build(), soft = new Build(), flat = new Build(); resetGrain();
  const move = room.build({ b, soft, flat, obj }), cookers = kitchen(b, soft, flat, room.look); cookers.oven.visible = cookers.griddle.visible = false;
  obj.add(cookers.stove, cookers.oven, cookers.griddle); b.done(obj); soft.done(obj, false, M.leaf()); flat.done(obj, false);
  const still = new Set(obj.children), d = dust(); obj.add(d.o); still.forEach(o => { if (!o.userData.moves) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  const leaf = M.leaf();
  return { obj, update(_dt, t) { leaf.userData.t.value = t; d.m.uniforms.t.value = t; move?.(t); }, setKitchen(k) { cookers.stove.visible = k === 'stove'; cookers.oven.visible = k === 'oven'; cookers.griddle.visible = k === 'griddle'; } };
}
export function makeSalonWorld(id: RoomId = 'casa'): World {
  const w = makeWorld({ ...ROOMS[id].sky, dir: SUN });
  w.setShadow([.2, 1, -1.2], 9.2); w.sun.shadow.radius = 6; return w;
}
