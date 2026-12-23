import * as THREE from 'three';
import { bumps, memo, rep, woodTex } from './textures';

/**
 * Materiais do jogo. Regra de estilo: nada de plástico brilhante.
 * Quase tudo é fosco, com um relevo discreto; só cerâmica, metal, olho e comida úmida têm brilho.
 * Todos ficam em cache: não altere um material devolvido daqui, use .clone().
 */
type P = THREE.MeshPhysicalMaterialParameters;
const std = (key: string, p: P) => memo('m:' + key + JSON.stringify([p.color, p.roughness]), () => new THREE.MeshStandardMaterial(p));
const phy = (key: string, p: P) => memo('m:' + key + JSON.stringify([p.color, p.roughness]), () => new THREE.MeshPhysicalMaterial(p));
const n = (k: number) => new THREE.Vector2(k, k);

export const mat = {
  /** tinta fosca (parede, móvel pintado) */
  paint: (color: string, roughness = .78) => std('paint', { color, roughness, normalMap: bumps.fine(), normalScale: n(.25) }),
  /** cerâmica esmaltada, levemente irregular */
  ceramic: (color: string, roughness = .3) => phy('ceramic', { color, roughness, normalMap: bumps.soft(), normalScale: n(.12), clearcoat: .5, clearcoatRoughness: .22 }),
  /** esmalte de panela */
  enamel: (color: string) => phy('enamel', { color, roughness: .42, normalMap: bumps.soft(), normalScale: n(.1), clearcoat: .55, clearcoatRoughness: .25 }),
  /** ferro fundido */
  iron: (color = '#2b2a2c') => std('iron', { color, roughness: .62, metalness: .35, normalMap: rep(bumps.fine(), 2), normalScale: n(.6) }),
  steel: (color = '#cfd3d6', roughness = .28) => std('steel', { color, roughness, metalness: 1, normalMap: bumps.brushed(), normalScale: n(.25) }),
  brass: () => std('brass', { color: '#d9a441', roughness: .3, metalness: 1, normalMap: bumps.soft(), normalScale: n(.06) }),
  /** tecido com trama; `r` = repetição da trama */
  cloth: (color: string, r = 3) => phy('cloth' + r, { color, roughness: .92, normalMap: rep(bumps.weave(), r), normalScale: n(.55), sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), .5) }),
  /** pele macia: fosca, com um leve calor na borda */
  skin: (color: string) => phy('skin', { color, roughness: .58, normalMap: bumps.soft(), normalScale: n(.05), sheen: .6, sheenRoughness: .5, sheenColor: new THREE.Color('#ff9a78').multiplyScalar(.5) }),
  hair: (color: string) => std('hair', { color, roughness: .55, normalMap: bumps.brushed(), normalScale: n(.8) }),
  leaf: (color = '#4c8f45') => std('leaf', { color, roughness: .6, side: THREE.DoubleSide, normalMap: bumps.soft(), normalScale: n(.3) }),
  clay: (color = '#c4684a') => std('clay', { color, roughness: .9, normalMap: bumps.fine(), normalScale: n(.6) }),
  /** madeira de peça única; veio ao longo de u */
  wood: (tone: 'claro' | 'mel' | 'escuro' = 'mel', roughness = .6) => {
    const c = { claro: ['#e2bd8a', '#c4935a'], mel: ['#cf9a5e', '#a06a37'], escuro: ['#8a5a36', '#5c3820'] }[tone];
    return std('wood' + tone, { ...woodTex(tone, c[0], c[1]), color: '#ffffff', roughness, normalScale: n(.5) });
  },
  /** cor chapada, sem luz: só para marcações do jogo (anel, pontilhado) */
  glow: (color: string, opacity = 1) => memo(`m:glow${color}${opacity}`, () => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false })),
};

/** Sombra de contato barata: um borrão escuro logo acima da superfície. rx e rz são os raios. */
export function contact(rx: number, rz = rx, k = .55) {
  const map = memo('contact', () => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, a] of [[0, 1], [.45, .85], [.65, .5], [.82, .17], [1, 0]]) r.addColorStop(t, `rgba(255,255,255,${a})`);
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  });
  const m = memo('contactM' + k, () => new THREE.MeshBasicMaterial({ map, color: '#3a2016', transparent: true, opacity: k, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const g = memo('contactG', () => { const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); q.userData.shared = true; return q; });
  const o = new THREE.Mesh(g, m); o.scale.set(rx * 1.25, 1, rz * 1.25); o.position.y = .006; o.renderOrder = 1; o.userData.noShadow = true;
  return o;
}
