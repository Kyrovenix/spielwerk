// Fixed-step clock: the simulation always advances in steps of 1/75 s, however often the screen
// is drawn. A 144 Hz screen draws more in-between pictures (interpolated with `alpha`), but the
// game runs exactly as fast as on a 60 Hz screen. Long frames are capped so a stalled tab does
// not race through seconds of play afterwards.
import { DT } from './constants.js';

export class FixedStepper {
  constructor(stepFn, { maxSteps = 8, speed = 1 } = {}) {
    this.stepFn = stepFn;
    this.acc = 0;
    this.maxSteps = maxSteps;
    this.speed = speed;
    this.steps = 0;
  }
  // Advance by `dt` real seconds; returns the number of simulation steps taken.
  advance(dt) {
    if (!(dt > 0)) return 0;
    this.acc += Math.min(dt, 0.25) * this.speed;
    let n = 0;
    while (this.acc >= DT && n < this.maxSteps) {
      this.stepFn();
      this.acc -= DT;
      n++;
    }
    if (n >= this.maxSteps && this.acc > DT) this.acc = 0; // too far behind: drop the backlog
    this.steps += n;
    return n;
  }
  get alpha() { return Math.min(1, this.acc / DT); }
  reset() { this.acc = 0; }
}
