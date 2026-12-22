Squatopia AR: golems walk out of your room, and you jab them and squat to duck
---
**Project:** Squatopia AR, Learn AR with SPECS Round 3. Core game rules and tests done, Lens Studio build starts this week.

**What it does:** Golems walk out of your room at you. A real jab throws a fireball where your fist goes; when a golem winds up, a real squat ducks its swing. Waves grow, brutes take 3 hits, three missed ducks end the run. The result card counts your punches and squats: a workout that feels like a fight.

**Why Specs, not a phone:**
- The golems stand on your floor and keep their place as you turn, so you fight in your own room.
- Your body is the controller: hand tracking catches the jab (fist from under 20 cm to over 30 cm ahead of your eyes at 0.7 m/s or more), head height catches the squat (calibrated in 1 s of standing). You can't punch with a phone in your hand.
- See-through means you keep seeing your furniture while you move.

**Design choices for glasses:**
- Waves spawn 4 m away inside about 50 degrees of where you're looking (narrow field of view), with edge arrows for anything outside it.
- Every swing has a 1.5 s wind-up with a glow and a sound, so nothing hits you from outside the view.
- Bright, simple golems for the additive display; the HUD floats below eye level, out of the line of fire.
- No stepping needed, nothing spawns closer than 4 m, and a clear-space check at the start.

**Where I'd love feedback:**
1. Is a 20 cm head drop the right duck, or should a duck need a fuller squat to count as exercise?
2. Fast jabs vs hand tracking: has anyone seen tracking drop on quick punches in the preview or on device?
3. Edge arrows vs spatial audio for golems outside the view: which reads better on Specs?

Repo with the plan and tests: https://github.com/clrke/squatopia-specs
