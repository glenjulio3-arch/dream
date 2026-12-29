---
trigger: glob
globs: "js/rpg.js, js/rpgcore.js, js/gear.js, js/gearui.js, js/theme.js, tests/rpg.test.mjs, tests/gear.test.mjs"
description: "Guardrails for XP, streaks, operations, loot, ranks and theme packs."
---

# Game layer
- XP is worked out from the logs each time, not stored. A rule change therefore rewrites history: check that no past XP, level or item is lost.
- Reward logging, workouts, protein and hitting the calorie target. Never reward eating less, losing faster, or training more than the plan. Workout XP stops at 6 a week.
- No punishments. XP, levels, items and freed sectors are never taken away.
- Fast early levels and small variable bonuses are intended.

# Theme
- The public theme is original. Never add Games Workshop / Warhammer names, art, logos or text to this repo.
- Personal theme packs are files the user imports on the phone. Their contents never go in the repo. The format is in `README.md`.
- Text on a custom colour must stay readable: `cleanStyle` in `js/theme.js` skips colours that fail.
