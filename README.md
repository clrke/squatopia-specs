# Squatopia AR

**Golems walk out of your room at you. Punch to throw fireballs; squat to duck their swings.** A Lens for Snap Specs,
entered in Devpost's Learn AR with SPECS (22 Dec 2026 to 25 Jan 2027).

- Every punch is a real jab, tracked from your hand: from under 20 cm to over 30 cm ahead of your eyes at 0.7 m/s.
- Every dodge is a real squat, tracked from your head height: duck 20 cm when a golem winds up.
- The Lens counts your punches and squats as a workout.

The plan, design notes and test plan: [`devpost/PLAN.md`](devpost/PLAN.md).

## Layout

- `src/core/`: the game rules in plain TypeScript (no engine imports), shared by the Lens and the tests.
  - `punch.ts`: the jab detector (ported from Squatopia 2's Reach rule).
  - `squat.ts`: squats and ducking from the tracked head height.
  - `game.ts`: waves, golems, fireballs, hearts and score; `update(t, {head, facing, fists})` returns events to draw.
- `test/`: Node tests that play the game with scripted bodies.
- `lens/` (coming): the Lens Studio project.

## Develop

    npm test    # Node 24 (runs the TypeScript directly)
