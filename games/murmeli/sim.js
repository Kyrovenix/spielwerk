// One fixed simulation step, shared by the game and its tests: moving parts first, then the
// hero is carried by whatever it stands on, moves, and meets hazards and updrafts.
import { interact } from './level.js';

export function simStep(level, hero, h, inp) {
  level.t += h;
  level.update(level.t, h);
  const g = hero.grounded ? hero.ground?.obj : null;
  if (g && g.moves) hero.yaw += g.carry(hero.pos) || 0;
  hero.inWind = false;
  hero.step(h, level.space, inp.move, inp.jump, inp.jumpHeld, inp.dash);
  interact(level, hero, h);
}
