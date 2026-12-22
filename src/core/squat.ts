// Squats from the tracked head height. Specs track the head in 6DoF, so unlike the Ray-Ban Display version (which
// guesses from acceleration) this reads the real height: calibrate the standing height, then a squat is the head going
// down by at least `depth` and coming back up to within `rise` of standing.
//
// "Low" (head below the dodge line) is what dodges a high swing in the game.

export const SQUAT = {
  calibrate: 1.0,   // s of standing to learn the height
  depth: 0.25,      // m below standing counts as down (a half squat for most people)
  rise: 0.1,        // m below standing counts as back up
  dodge: 0.2,       // m below standing ducks under a high swing
  drift: 0.02,      // standing height follows slow drift (m/s) while standing, e.g. the player shifting their feet
};

export type SquatEvent = { kind: 'down' | 'rep'; t: number; depth: number };

export class SquatDetector {
  standing = 0;
  calibrated = false;
  reps = 0;
  private samples: number[] = [];
  private startT: number | null = null;
  private down = false;
  private deepest = 0;
  private lastT = 0;

  /** One frame with the head's height (m). Returns 'down' when a squat starts and 'rep' when it completes. */
  update(t: number, headY: number): SquatEvent | null {
    const dt = this.lastT ? Math.min(0.1, Math.max(0, t - this.lastT)) : 0;
    this.lastT = t;
    if (!this.calibrated) {
      if (this.startT === null) this.startT = t;
      this.samples.push(headY);
      if (t - this.startT >= SQUAT.calibrate && this.samples.length >= 5) {
        const sorted = [...this.samples].sort((a, b) => a - b);
        this.standing = sorted[Math.floor(sorted.length / 2)];
        this.calibrated = true;
      }
      return null;
    }
    const drop = this.standing - headY;
    if (!this.down) {
      // standing: follow slow drift (never fast enough to swallow a squat), and rising above the old height re-bases it
      if (headY > this.standing) this.standing = headY;
      else if (drop < SQUAT.rise) this.standing -= Math.min(drop, SQUAT.drift * dt);
      if (drop >= SQUAT.depth) {
        this.down = true;
        this.deepest = drop;
        return { kind: 'down', t, depth: drop };
      }
      return null;
    }
    if (drop > this.deepest) this.deepest = drop;
    if (drop <= SQUAT.rise) {
      this.down = false;
      this.reps++;
      return { kind: 'rep', t, depth: this.deepest };
    }
    return null;
  }

  /** True while the head is low enough to duck under a high swing. */
  ducking(headY: number): boolean {
    return this.calibrated && this.standing - headY >= SQUAT.dodge;
  }

  recalibrate(): void {
    this.calibrated = false;
    this.samples = [];
    this.startT = null;
    this.down = false;
  }
}
