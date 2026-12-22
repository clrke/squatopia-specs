import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PunchDetector } from '../src/core/punch.ts';
import { SquatDetector, SQUAT } from '../src/core/squat.ts';
import { Game, RULES, type GameEvent, type Input } from '../src/core/game.ts';
import { v3, type V3, add, scale, sub, norm, flat } from '../src/core/vec.ts';

const HZ = 60;
const HEAD = v3(0, 1.62, 0);
const FWD = v3(0, 0, -1);

/** A fist path: rest at `rest` cm ahead, then a jab to `reach` cm over `ms` milliseconds, then back. */
function jab(det: PunchDetector, t0: number, { rest = 0.12, reach = 0.5, ms = 250, head = HEAD, facing = FWD } = {}) {
  const fwd = flat(facing);
  const side = v3(-fwd.z * 0.15, -0.25, fwd.x * 0.15); // to the right of the facing, below the eyes
  const at = (d: number) => add(add(head, side), scale(fwd, d));
  const out = [];
  let t = t0;
  for (let i = 0; i < 10; i++, t += 1 / HZ) out.push(...det.update(t, head, facing, [at(rest)]));
  const n = Math.max(2, Math.round((ms / 1000) * HZ));
  for (let i = 1; i <= n; i++, t += 1 / HZ) out.push(...det.update(t, head, facing, [at(rest + ((reach - rest) * i) / n)]));
  for (let i = 1; i <= n; i++, t += 1 / HZ) out.push(...det.update(t, head, facing, [at(reach - ((reach - rest) * i) / n)]));
  return { punches: out, t };
}

test('a quick jab is one punch; a slow reach is none', () => {
  const d = new PunchDetector();
  const fast = jab(d, 0, { ms: 200 });
  assert.equal(fast.punches.length, 1);
  assert.ok(fast.punches[0].speed > 1);
  const slow = jab(d, fast.t + 1, { ms: 1500 });
  assert.equal(slow.punches.length, 0);
});

test('punches work in whatever direction the head faces', () => {
  for (const facing of [v3(1, 0, 0), v3(0, 0, 1), norm(v3(-1, -0.4, -1))]) {
    const d = new PunchDetector();
    const r = jab(d, 0, { facing, ms: 200 });
    assert.equal(r.punches.length, 1, JSON.stringify(facing));
    assert.ok(r.punches[0].velocity.x * flat(facing).x + r.punches[0].velocity.z * flat(facing).z > 0);
  }
});

test('a hand held out does not re-fire until it comes back', () => {
  const d = new PunchDetector();
  let t = 0, count = 0;
  const at = (z: number) => v3(0.15, 1.4, -z);
  for (let i = 0; i < 10; i++, t += 1 / HZ) count += d.update(t, HEAD, FWD, [at(0.1)]).length;
  for (let i = 0; i < 12; i++, t += 1 / HZ) count += d.update(t, HEAD, FWD, [at(0.1 + 0.04 * i)]).length; // out fast
  // wiggle forward and back far out: never under 20 cm, so no new punch
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < 6; i++, t += 1 / HZ) count += d.update(t, HEAD, FWD, [at(0.4 + 0.03 * i)]).length;
    for (let i = 0; i < 6; i++, t += 1 / HZ) count += d.update(t, HEAD, FWD, [at(0.58 - 0.03 * i)]).length;
  }
  assert.equal(count, 1);
});

test('losing hand tracking mid-jab does not throw a stale punch', () => {
  const d = new PunchDetector();
  let t = 0, count = 0;
  for (let i = 0; i < 10; i++, t += 1 / HZ) count += d.update(t, HEAD, FWD, [v3(0, 1.4, -0.1)]).length;
  count += d.update(t, HEAD, FWD, [null]).length; t += 0.3;
  count += d.update(t, HEAD, FWD, [v3(0, 1.4, -0.5)]).length; // reappears far out: one sample, no velocity
  assert.equal(count, 0);
});

function squatPath(det: SquatDetector, t0: number, { depth = 0.4, down = 1, hold = 0.2, stand = 1.62 } = {}) {
  const evs = [];
  let t = t0;
  const n = Math.round(down * HZ);
  for (let i = 1; i <= n; i++, t += 1 / HZ) { const e = det.update(t, stand - (depth * i) / n); if (e) evs.push(e); }
  for (let i = 0; i < hold * HZ; i++, t += 1 / HZ) { const e = det.update(t, stand - depth); if (e) evs.push(e); }
  for (let i = 1; i <= n; i++, t += 1 / HZ) { const e = det.update(t, stand - depth + (depth * i) / n); if (e) evs.push(e); }
  return { evs, t };
}

test('squats are counted from head height after calibration', () => {
  const d = new SquatDetector();
  let t = 0;
  for (; t < 1.2; t += 1 / HZ) d.update(t, 1.62 + (t % 0.1) * 0.01);
  assert.ok(d.calibrated);
  assert.ok(Math.abs(d.standing - 1.62) < 0.01);
  for (let k = 0; k < 5; k++) t = squatPath(d, t).t;
  assert.equal(d.reps, 5);
  const shallow = squatPath(d, t, { depth: 0.15 });
  assert.equal(shallow.evs.length, 0, 'a 15 cm dip is not a squat');
});

test('standing height follows slow drift but not a squat', () => {
  const d = new SquatDetector();
  let t = 0;
  for (; t < 1.2; t += 1 / HZ) d.update(t, 1.62);
  // the player slowly sinks 5 cm over 10 s (shifting feet), then squats from there
  for (let i = 0; i < 600; i++, t += 1 / HZ) d.update(t, 1.62 - (0.05 * i) / 600);
  assert.ok(d.standing < 1.6, `standing ${d.standing}`);
  t = squatPath(d, t, { stand: 1.57, depth: 0.35 }).t;
  assert.equal(d.reps, 1);
});

test('ducking is a 20 cm drop', () => {
  const d = new SquatDetector();
  for (let t = 0; t < 1.2; t += 1 / HZ) d.update(t, 1.6);
  assert.equal(d.ducking(1.45), false);
  assert.equal(d.ducking(1.39), true);
  assert.equal(SQUAT.dodge, 0.2);
});

// ---- the game, played by a scripted body

type Body = { head: V3; facing: V3; fist: V3 | null };

function run(g: Game, seconds: number, body: (t: number, g: Game) => Body, t0 = 0) {
  const evs: GameEvent[] = [];
  let t = t0;
  for (let i = 0; i < seconds * HZ; i++, t += 1 / HZ) {
    const b = body(t, g);
    const input: Input = { head: b.head, facing: b.facing, fists: [b.fist, null] };
    evs.push(...g.update(t, input));
  }
  return { evs, t };
}

const standStill = (): Body => ({ head: HEAD, facing: FWD, fist: v3(0.15, 1.35, -0.1) });

test('the game calibrates, then golems spawn ahead and walk in', () => {
  const g = new Game(42);
  const { evs } = run(g, 4, standStill);
  assert.equal(evs[0].type, 'calibrated');
  assert.ok(evs.some((e) => e.type === 'wave' && e.n === 1));
  const spawns = evs.filter((e) => e.type === 'spawn');
  assert.ok(spawns.length >= 1);
  for (const s of spawns) {
    if (s.type !== 'spawn') continue;
    const d = Math.hypot(s.enemy.pos.x, s.enemy.pos.z);
    assert.ok(Math.abs(d - RULES.spawnDist) < 0.6, `spawned ${d.toFixed(2)} m away`);
    assert.ok(s.enemy.pos.z < 0, 'in front of the player');
    assert.ok(Math.abs(s.enemy.pos.y - (1.62 - RULES.eyeHeight)) < 0.02, 'on the floor');
  }
  assert.ok(g.enemies.some((e) => Math.hypot(e.pos.x, e.pos.z) < RULES.spawnDist - 0.5), 'walking in');
});

test('standing still loses all hearts to swings; ducking every swing survives', () => {
  const lazy = new Game(7);
  const r = run(lazy, 60, standStill);
  const over = r.evs.find((e) => e.type === 'over');
  assert.ok(over, 'game over');
  assert.equal(r.evs.filter((e) => e.type === 'hurt').length, RULES.hearts);
  assert.equal(r.evs.filter((e) => e.type === 'warn').length >= RULES.hearts, true);

  // a body that squats whenever a golem is winding up
  const ducker = new Game(7);
  const duckBody = (t: number, g: Game): Body => {
    const winding = g.enemies.some((e) => e.state === 'windup' && e.timer < 0.9);
    return { head: v3(0, winding ? 1.3 : 1.62, 0), facing: FWD, fist: v3(0.15, 1.35, -0.1) };
  };
  const d = run(ducker, 40, duckBody);
  assert.equal(d.evs.some((e) => e.type === 'hurt'), false);
  assert.ok(d.evs.filter((e) => e.type === 'dodge').length >= 3);
  assert.ok(ducker.stats.squats >= 3, 'ducking counts as squats');
});

test('a jab at a golem throws a fireball that hits it', () => {
  const g = new Game(3);
  // wait for the first golem
  let { t } = run(g, 3, standStill);
  const target = g.enemies.find((e) => e.state !== 'dead');
  assert.ok(target, 'a golem is out');
  // face the golem and jab at it
  const aim = flat(sub(target.pos, HEAD));
  let phase = 0;
  const jabBody = (tt: number): Body => {
    const u = tt - t;
    const d = u < 0.2 ? 0.1 : u < 0.4 ? 0.1 + ((u - 0.2) / 0.2) * 0.45 : 0.55;
    phase = u;
    return { head: HEAD, facing: aim, fist: add(add(HEAD, v3(0, -0.25, 0)), scale(aim, d)) };
  };
  const r = run(g, 2.5, jabBody, t);
  assert.ok(phase > 2);
  assert.ok(r.evs.some((e) => e.type === 'shot'), 'fireball thrown');
  const hit = r.evs.find((e) => e.type === 'hit');
  assert.ok(hit && hit.type === 'hit' && hit.enemy.id === target.id, 'it hits the golem');
  assert.ok(r.evs.some((e) => e.type === 'kill'));
  assert.equal(g.stats.kills, 1);
  assert.ok(g.stats.score >= RULES.score.grunt);
});

test('a punch the other way misses', () => {
  const g = new Game(3);
  let { t } = run(g, 3, standStill);
  const back = v3(0, 0, 1);
  const r = run(g, 2, (tt) => {
    const u = tt - t;
    const d = u < 0.2 ? 0.1 : u < 0.4 ? 0.1 + ((u - 0.2) / 0.2) * 0.45 : 0.55;
    return { head: HEAD, facing: back, fist: add(add(HEAD, v3(0, -0.25, 0)), scale(back, d)) };
  }, t);
  assert.ok(r.evs.some((e) => e.type === 'shot'));
  assert.equal(r.evs.some((e) => e.type === 'hit'), false);
  assert.ok(r.evs.some((e) => e.type === 'miss'));
});

test('clearing a wave pauses, then the next wave is bigger', () => {
  const g = new Game(11);
  // an auto-player: duck every swing, and when nothing is winding up, jab at the nearest golem
  let jabStart = -1, aim = FWD;
  const bot = (t: number, game: Game): Body => {
    const winding = game.enemies.some((e) => e.state === 'windup' && e.timer < 0.9);
    const target = game.enemies.filter((e) => e.state !== 'dead').sort((a, b) => Math.hypot(a.pos.x, a.pos.z) - Math.hypot(b.pos.x, b.pos.z))[0];
    if (target && (jabStart < 0 || t - jabStart > 0.9) && game.phase === 'play') { jabStart = t; aim = flat(sub(target.pos, HEAD)); }
    const u = t - jabStart;
    const d = jabStart < 0 || u > 0.6 ? 0.1 : u < 0.15 ? 0.1 : u < 0.35 ? 0.1 + ((u - 0.15) / 0.2) * 0.45 : 0.55;
    return { head: v3(0, winding ? 1.3 : 1.62, 0), facing: aim, fist: add(add(v3(0, 1.62, 0), v3(0, -0.25, 0)), scale(aim, d)) };
  };
  const r = run(g, 120, bot);
  const waves = r.evs.filter((e) => e.type === 'wave');
  assert.ok(waves.length >= 3, `reached ${waves.length} waves`);
  const counts = waves.map((w) => (w.type === 'wave' ? w.count : 0));
  assert.ok(counts[1] > counts[0]);
  assert.equal(r.evs.some((e) => e.type === 'over'), false, 'the bot survives');
  assert.ok(g.stats.kills >= 7);
  assert.ok(g.stats.punches >= g.stats.kills);
});

test('the same seed replays the same game', () => {
  const a = run(new Game(5), 20, standStill).evs.map((e) => e.type).join(',');
  const b = run(new Game(5), 20, standStill).evs.map((e) => e.type).join(',');
  assert.equal(a, b);
});
