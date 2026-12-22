// Squatopia AR, the game rules, engine-agnostic: Lens Studio scripts feed it the head and fist positions every frame
// and draw what it reports; tests feed it scripted bodies.
//
// Golems walk at you out of your room. Punch (a real jab) to throw a fireball; squat to duck their swings. Waves grow,
// brutes take three hits, and three missed ducks end the run. Squats and punches are counted as a workout.

import { type V3, v3, add, sub, scale, norm, flat, yaw, dist, segDist, rng } from './vec.ts';
import { PunchDetector, type Punch } from './punch.ts';
import { SquatDetector } from './squat.ts';

export const RULES = {
  hearts: 3,
  spawnDist: 4.0,        // m from the player
  spawnArc: 0.85,        // rad either side of the facing at the wave's start (about +-50 degrees)
  stopDist: 1.3,         // m: golems stop here and swing
  walk: 0.55,            // m/s
  windup: 1.5,           // s of telegraph before a swing lands
  recover: 1.4,          // s after a swing
  maxAlive: 3,
  shotLife: 1.6,         // s
  shotMin: 5, shotMax: 14, shotScale: 4, // fireball speed = hand speed x 4, clamped (m/s)
  hitRadius: 0.5,        // m around a golem's chest
  chest: 1.1,            // m above the floor
  eyeHeight: 1.62,       // m: floor = standing eye height - this (until calibrated: head - this)
  wavePause: 3,          // s between waves
  score: { grunt: 100, brute: 300, dodge: 50, squat: 10 },
};

export type Kind = 'grunt' | 'brute';
export type Enemy = { id: number; kind: Kind; pos: V3; hp: number; state: 'walk' | 'windup' | 'recover' | 'dead'; timer: number };
export type Shot = { id: number; pos: V3; vel: V3; age: number; hand: number };
export type Input = { head: V3; facing: V3; fists: (V3 | null)[] };

export type Stats = { score: number; wave: number; kills: number; punches: number; hits: number; dodges: number; squats: number; seconds: number };

export type GameEvent =
  | { type: 'calibrated'; standing: number }
  | { type: 'wave'; n: number; count: number }
  | { type: 'spawn'; enemy: Enemy }
  | { type: 'shot'; shot: Shot }
  | { type: 'miss'; shot: Shot }
  | { type: 'hit'; enemy: Enemy; shot: Shot }
  | { type: 'kill'; enemy: Enemy; points: number }
  | { type: 'warn'; enemy: Enemy }
  | { type: 'dodge'; enemy: Enemy; points: number }
  | { type: 'hurt'; enemy: Enemy; hearts: number }
  | { type: 'squat'; reps: number; depth: number }
  | { type: 'over'; stats: Stats };

export type Phase = 'calibrating' | 'play' | 'pause' | 'over';

export class Game {
  phase: Phase = 'calibrating';
  hearts = RULES.hearts;
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  stats: Stats = { score: 0, wave: 0, kills: 0, punches: 0, hits: 0, dodges: 0, squats: 0, seconds: 0 };
  readonly punches = new PunchDetector();
  readonly squats = new SquatDetector();
  private rand: () => number;
  private nextId = 1;
  private t0: number | null = null;
  private lastT = 0;
  private toSpawn = 0;
  private spawnTimer = 0;
  private pauseTimer = 0;
  private waveFacing: V3 = v3(0, 0, -1);
  private origin: V3 = v3();

  constructor(seed = 1) { this.rand = rng(seed); }

  /** The floor height, from the calibrated standing eye height. */
  floor(head: V3): number {
    return (this.squats.calibrated ? this.squats.standing : head.y) - RULES.eyeHeight;
  }

  update(t: number, input: Input): GameEvent[] {
    const ev: GameEvent[] = [];
    if (this.t0 === null) { this.t0 = t; this.lastT = t; }
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    if (this.phase === 'over') return ev;

    // body: squats always count; punches only in play
    const wasCalibrated = this.squats.calibrated;
    const sq = this.squats.update(t, input.head.y);
    if (!wasCalibrated && this.squats.calibrated) {
      ev.push({ type: 'calibrated', standing: this.squats.standing });
      this.origin = v3(input.head.x, 0, input.head.z);
      this.waveFacing = flat(input.facing);
      this.startWave(1, ev);
    }
    if (sq?.kind === 'rep') {
      this.stats.squats++;
      if (this.phase === 'play' || this.phase === 'pause') this.stats.score += RULES.score.squat;
      ev.push({ type: 'squat', reps: this.stats.squats, depth: sq.depth });
    }
    if (this.phase === 'calibrating') return ev;
    this.stats.seconds += dt;

    for (const p of this.punches.update(t, input.head, input.facing, input.fists)) this.throwShot(p, ev);
    this.moveShots(dt, input.head, ev);
    this.moveEnemies(dt, input, ev);
    if ((this.phase as Phase) === 'over') return ev; // moveEnemies can end the game

    if (this.phase === 'pause') {
      this.pauseTimer -= dt;
      if (this.pauseTimer <= 0) { this.waveFacing = flat(input.facing); this.startWave(this.stats.wave + 1, ev); }
      return ev;
    }
    // spawning
    this.spawnTimer -= dt;
    const alive = this.enemies.filter((e) => e.state !== 'dead').length;
    if (this.toSpawn > 0 && this.spawnTimer <= 0 && alive < RULES.maxAlive) {
      this.spawn(input.head, ev);
      this.toSpawn--;
      this.spawnTimer = Math.max(1.2, 3 - 0.3 * this.stats.wave);
    }
    if (this.toSpawn === 0 && alive === 0 && !ev.some((e) => e.type === 'spawn')) {
      this.phase = 'pause';
      this.pauseTimer = RULES.wavePause;
      this.enemies = [];
    }
    return ev;
  }

  private startWave(n: number, ev: GameEvent[]): void {
    this.stats.wave = n;
    this.toSpawn = 2 + n;
    this.spawnTimer = 0.5;
    this.phase = 'play';
    ev.push({ type: 'wave', n, count: this.toSpawn });
  }

  private spawn(head: V3, ev: GameEvent[]): void {
    const kind: Kind = this.stats.wave >= 3 && this.rand() < 0.3 ? 'brute' : 'grunt';
    const dir = yaw(this.waveFacing, (this.rand() * 2 - 1) * RULES.spawnArc);
    const at = add(v3(head.x, 0, head.z), scale(dir, RULES.spawnDist));
    const e: Enemy = { id: this.nextId++, kind, pos: v3(at.x, this.floor(head), at.z), hp: kind === 'brute' ? 3 : 1, state: 'walk', timer: 0 };
    this.enemies.push(e);
    ev.push({ type: 'spawn', enemy: { ...e, pos: { ...e.pos } } }); // a snapshot: the live golem keeps walking
  }

  private throwShot(p: Punch, ev: GameEvent[]): void {
    this.stats.punches++;
    const speed = Math.max(RULES.shotMin, Math.min(RULES.shotMax, p.speed * RULES.shotScale));
    const s: Shot = { id: this.nextId++, pos: p.from, vel: scale(norm(p.velocity), speed), age: 0, hand: p.hand };
    this.shots.push(s);
    ev.push({ type: 'shot', shot: s });
  }

  private moveShots(dt: number, head: V3, ev: GameEvent[]): void {
    const keep: Shot[] = [];
    for (const s of this.shots) {
      const from = s.pos;
      s.pos = add(s.pos, scale(s.vel, dt));
      s.age += dt;
      const target = this.enemies.find((e) => e.state !== 'dead' && segDist(this.chest(e), from, s.pos) <= RULES.hitRadius);
      if (target) {
        this.stats.hits++;
        target.hp--;
        ev.push({ type: 'hit', enemy: target, shot: s });
        if (target.hp <= 0) {
          target.state = 'dead';
          const points = RULES.score[target.kind];
          this.stats.kills++;
          this.stats.score += points;
          ev.push({ type: 'kill', enemy: target, points });
        }
        continue;
      }
      if (s.age >= RULES.shotLife || s.pos.y < this.floor(head)) { ev.push({ type: 'miss', shot: s }); continue; }
      keep.push(s);
    }
    this.shots = keep;
  }

  private moveEnemies(dt: number, input: Input, ev: GameEvent[]): void {
    const me = v3(input.head.x, 0, input.head.z);
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const flatPos = v3(e.pos.x, 0, e.pos.z);
      const d = dist(flatPos, me);
      if (e.state === 'walk') {
        if (d > RULES.stopDist) {
          const step = Math.min(RULES.walk * dt, d - RULES.stopDist);
          const to = scale(norm(sub(me, flatPos)), step);
          e.pos = v3(e.pos.x + to.x, e.pos.y, e.pos.z + to.z);
        } else {
          e.state = 'windup'; e.timer = RULES.windup;
          ev.push({ type: 'warn', enemy: e });
        }
        continue;
      }
      e.timer -= dt;
      if (e.timer > 0) continue;
      if (e.state === 'windup') {
        if (this.squats.ducking(input.head.y)) {
          this.stats.dodges++;
          this.stats.score += RULES.score.dodge;
          ev.push({ type: 'dodge', enemy: e, points: RULES.score.dodge });
        } else {
          this.hearts--;
          ev.push({ type: 'hurt', enemy: e, hearts: this.hearts });
          if (this.hearts <= 0) {
            this.phase = 'over';
            ev.push({ type: 'over', stats: { ...this.stats } });
            return;
          }
        }
        e.state = 'recover'; e.timer = RULES.recover;
      } else if (e.state === 'recover') {
        e.state = 'windup'; e.timer = RULES.windup;
        ev.push({ type: 'warn', enemy: e });
      }
    }
  }

  chest(e: Enemy): V3 { return v3(e.pos.x, e.pos.y + RULES.chest * (e.kind === 'brute' ? 1.25 : 1), e.pos.z); }
}
