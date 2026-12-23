import { makeWorld } from '../core/engine';
import { contact, mat } from '../core/materials';
import { ball, capsule, disc, lathe, rbox } from '../core/shapes';
import { rep, woodTex } from '../core/textures';
import { mesh } from '../core/util';
import * as THREE from 'three';
import type { View } from '../vitrine';
export const views: Record<string, () => View> = {
  luz: () => {
    const w = makeWorld(), s = w.scene, f = woodTex('piso', '#c99a66', '#9c6b3d', 8);
    s.add(mesh(new THREE.PlaneGeometry(16, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rep(f.map, 3, 2), normalMap: rep(f.normalMap, 3, 2), roughness: .6 })));
    s.add(mesh(new THREE.PlaneGeometry(16, 8), mat.paint('#e8cdb5'), [0, 4, -3]));
    const m = [mat.ceramic('#f4ece0'), mat.enamel('#c9553f'), mat.iron(), mat.steel(), mat.cloth('#3f7f78'), mat.skin('#e8b48e'), mat.wood('mel'), mat.leaf(), mat.clay(), mat.hair('#5a3322'), mat.brass(), mat.paint('#6fa394')];
    m.forEach((k, i) => { const x = (i % 6 - 2.5) * 1.3, z = i < 6 ? -.6 : 1; s.add(mesh(ball(.5), k, [x, .5, z])); const c = contact(.45); c.position.x = x; c.position.z = z; s.add(c); });
    s.add(mesh(rbox(1, 1.6, .6, .06), mat.wood('claro'), [-4.6, .8, -1.5]), mesh(disc(.8, .1), mat.wood('escuro'), [4.7, .9, -1]), mesh(capsule(.1, .7), mat.wood('escuro'), [4.7, .45, -1]), mesh(lathe([[0, 0], [.5, 0], [.7, .4], [.66, .4], [.46, .05], [0, .05]]), mat.ceramic('#4f8f86'), [4.7, 1, -1]));
    w.setShadow([0, 0, 0], 7); return { world: w, shot: { t: [0, .8, 0], w: 11, h: 5, pitch: .35 } };
  },
};
