import { layIntro, makePlay, newIntro } from '../models/inicio';
import { makePerson } from '../models/people';
import { LOTS, makeStreet } from '../models/street';
import type { View } from '../vitrine';

/** A cara da tela inicial. `i` = em qual restaurante a chef está. */
function inicio(i = 0): View {
  const s = makeStreet(), chef = makePerson(0), play = makePlay(), asp = innerWidth / innerHeight, tall = asp < 1.05; s.setTall(tall);
  LOTS.forEach((id, k) => { s.setPaint(id, k <= i ? 2 : k === i + 1 ? .45 : 0); s.setOpen(id, k <= i); s.locks[id].obj.visible = k > i; });
  const [x, , z] = s.at(LOTS[i], 0, 0, 0), o = layIntro(newIntro(), x, z, asp); s.look(o.shot.t[0], 7); s.air(true, LOTS[i], 0);
  chef.obj.scale.setScalar(.74); chef.obj.position.set(...o.chef); chef.obj.rotation.y = o.turn; chef.pose = 'wave'; chef.face = 'ok'; play.obj.position.set(...o.play); play.obj.scale.setScalar(o.r); play.press(0); play.load(1); s.world.scene.add(chef.obj, play.obj);
  return { world: s.world, shot: o.shot, update(dt, t) { s.update(dt, t); chef.update(dt, t); } };
}
export const views: Record<string, () => View> = Object.fromEntries(LOTS.map((id, i) => [id, () => inicio(i)]));
