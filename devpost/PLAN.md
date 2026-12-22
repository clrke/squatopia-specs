# Squatopia AR: planning document

Entry for Devpost's **Learn AR with SPECS** (22 Dec 2026 to 25 Jan 2027). A Lens for Snap Specs, built in Lens Studio
by a coding agent (Claude Code) through CLAD and the Lens Studio MCP, tested in the Lens Studio preview.

## The idea

**Golems walk out of your room at you. Punch to throw fireballs; squat to duck their swings.**

It's a workout that feels like a fight: every punch is a real jab, every dodge is a real squat, and the Lens counts both.
It grows out of Squatopia, a WebXR fireball game for Quest, and Squat Coach, a squat counter for Meta Ray-Ban Display.

## Why glasses, and why Specs

- **The enemies are in your room.** Specs track the world in 6DoF, so golems stand on your floor, keep their place as you
  move, and come at you from where they spawned. A phone or a 2D display can't do that.
- **Your body is the controller.** Specs track your hands (punches) and your head height (squats). No controller, no
  phone in hand: you can't punch with something in your hand anyway.
- **See-through matters for a workout.** You see your furniture while you jab and duck, so it's safer than a closed
  headset, and a short session fits anywhere.

## How it plays

| Moment | What you do | What the Lens does |
|---|---|---|
| Start | Stand still for a second | Learns your standing eye height (median of 1 s) and where the floor is |
| A wave | Turn to face the golems | 2 + wave golems spawn 4 m away within about 50 degrees of where you look, walk in at 0.55 m/s |
| Attack | Jab at a golem | A jab (fist from under 20 cm to over 30 cm ahead of your eyes at 0.7 m/s or more) throws a fireball along your fist's own direction, its speed from your punch speed |
| Defend | Squat when a golem winds up | A golem 1.3 m away winds up for 1.5 s (a glowing arm and a sound), then swings high: with your head 20 cm or more below standing, you duck it |
| Waves | Keep going | Brutes (3 hits) join from wave 3; up to 3 golems at once |
| End | Miss three ducks | The result card: score, waves, punches, hits, squats, dodges, time |

Scoring: a golem 100, a brute 300, a dodge 50, every full squat 10.

## Design for glasses (what we learned and applied)

- **Spawn where the player looks.** Specs' field of view is narrow, so each wave spawns inside an arc around the facing
  at the wave's start; an off-screen golem gets a small edge arrow.
- **Telegraph before every hit.** 1.5 s of wind-up with a sound, so a swing is never a surprise from outside the view.
- **Readable at a distance.** Golems are big, bright and simple (additive display: dark colors vanish), and the HUD is a
  small floating panel below eye level that follows the head lazily, never in the line of fire.
- **No hand needed for menus.** Pinch to start, and look plus pinch for the result card; punches never press buttons.
- **Calm onboarding.** A 3-step tutorial: one golem to punch, one swing to duck, then wave 1.
- **Safety.** A clear-space reminder at start, no stepping required, and enemies never spawn closer than 4 m.

## Architecture

- `src/core/` is the game in plain TypeScript with no engine imports: `punch.ts` (the jab detector), `squat.ts` (head
  height squats and ducking), `game.ts` (waves, golems, fireballs, hearts, score) and `vec.ts`. The same files run in
  Lens Studio and in Node tests.
- `lens/` (next) is the Lens Studio project. One `GameController` script reads the camera (head) and the Spectacles
  Interaction Kit's hand joints (fist = the middle knuckle), calls `game.update()` every frame and turns the returned
  events into visuals and sounds: spawn, walk, wind-up glow, fireball, hit spark, death, duck flash, hearts, result.

## How the agent builds and tests it (CLAD)

1. **Unit tests first** (`npm test`, 13 tests now): jab vs slow reach, punches in every facing, no re-fire while the
   arm is out, tracking loss, squat calibration and drift, ducking, spawning, swings with and without ducking, a
   fireball hitting and missing, waves growing, a bot that survives three waves, and seeded replays.
2. **Lens Studio MCP**: the agent builds the scene (golem prefab, fireball, HUD), wires the scripts, compiles, and
   reads the Logger for errors.
3. **LEAF tests in the preview**: the agent moves the preview camera down and up to fake squats and ducks, and
   simulates hand interactions to throw jabs, then checks the game's events and the score.
4. **Recording**: the demo video is a screen recording of the preview, as the rules ask.

## Milestones

| Date | Goal |
|---|---|
| 22 Dec | Plan, core rules and tests (done) |
| By 29 Dec | Lens Studio scene: golems walk in, fireballs fly, duck works in the preview |
| By 5 Jan | Tutorial, HUD, sounds, result card, LEAF tests |
| By 12 Jan | Art pass, performance check, playtest notes |
| By 19 Jan | Demo video, Devpost write-up |
| 25 Jan | Submit (deadline hour to confirm on the rules page) |

## Risks

- **Fast jabs and hand tracking.** A jab can blur or leave the cameras' view. The detector needs only 2 samples within
  80 ms, keeps the arm/fire rule (so a lost hand never fires late), and fireballs are generous (0.5 m hit radius).
- **Preview vs device.** We don't have Specs; everything is tested in the Lens Studio preview, as the hackathon allows.
- **Field of view.** Golems outside the view get edge arrows, and waves spawn in front.
