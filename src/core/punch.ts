// The punch ("Reach") detector, ported from Squatopia 2 (squatopia2-webxr/js/main.js, the CrawlDetector rule):
// a fist that goes from under 20 cm to over 30 cm ahead of the eyes while moving forward at 0.7 m/s or more throws a
// punch. The hand has to come back under 20 cm before it can punch again, so one jab is one punch.
//
// "Ahead" is measured along the head's horizontal facing, so punching works wherever the player turns.

import { type V3, sub, dot, len, scale, flat } from './vec.ts';

export const PUNCH = { arm: 0.2, fire: 0.3, speed: 0.7, window: 0.08 };

export type Punch = { hand: number; from: V3; velocity: V3; speed: number; t: number };

type HandState = { armed: boolean; history: { t: number; p: V3 }[] };

export class PunchDetector {
  hands: HandState[] = [];

  /**
   * One frame. `fists[i]` is hand i's fist position (null when the hand isn't tracked), `head` the eye position and
   * `facing` the head's forward direction. Returns the punches thrown this frame.
   */
  update(t: number, head: V3, facing: V3, fists: (V3 | null)[]): Punch[] {
    const fwd = flat(facing);
    const out: Punch[] = [];
    fists.forEach((fist, i) => {
      const s = (this.hands[i] ??= { armed: false, history: [] });
      if (!fist) { s.history.length = 0; return; }
      s.history.push({ t, p: fist });
      while (s.history.length > 2 && t - s.history[0].t > PUNCH.window) s.history.shift();
      const ahead = dot(sub(fist, head), fwd);
      if (ahead < PUNCH.arm) s.armed = true;
      if (s.history.length < 2) return;
      const first = s.history[0], last = s.history[s.history.length - 1];
      const span = last.t - first.t;
      if (span < 0.02) return;
      const velocity = scale(sub(last.p, first.p), 1 / span);
      if (s.armed && ahead > PUNCH.fire && dot(velocity, fwd) >= PUNCH.speed) {
        s.armed = false;
        out.push({ hand: i, from: fist, velocity, speed: len(velocity), t });
      }
    });
    return out;
  }

  reset(): void { this.hands = []; }
}
