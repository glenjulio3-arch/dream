---
trigger: model_decision
description: "Read before changing calorie or protein targets, the check-in, weight trend, workout templates, exercises, cardio goals, heart-rate zones, the diary, rest days or the weekly review."
---

# Targets
- Maintenance: Mifflin-St Jeor x activity. Default loss 0.7% of body weight a week, capped at 1%. Protein minimum 120 g. Calories never go below resting energy, so the real loss rate can be slower than the chosen one: show the real rate and dates.
- First check-in is 3 weeks after tracking starts, then every 2 weeks, and moves maintenance by at most 150 kcal. Only full days count (`js/daycore.js`).
- The ranges in `js/accuracy.js` and the lighter-weights rule after a break in `js/gymcore.js` are rules of thumb, not study results. Don't present them as research.

# Training
- Default style is `machine`. The user prefers machines over floor work and free weights. No kneeling exercises in templates, and leg work starts light.
- Double progression inside a rep range. A lighter week is offered after 5 trained weeks but is optional: trials show no muscle gain from it.
- Every main muscle gets at least 4 weekly sets in every plan (a test checks it).
- Weekly tuning (`js/tunecore.js`, `js/tune.js`): after each finished week, at most +1 set for 2 muscles and +5 min cardio, saved in `tuneLog` and undoable in the review. It never goes below the template and never changes a started workout (`goal` on the item).
- Papers behind the plans are in `js/evidence.js`. Check a paper before adding it; label untested steps as rules of thumb.
- Plan spots are saved by position (swaps, tuning): replace an exercise in place, never insert one in the middle of a day.
- An exercise with `timed: true` (plank) logs seconds only. `stack` is a pin list, so progression goes to the next pin.
- Photos of the gym's own machines go in `img/gym/<id>.jpg` with `gymImg` on the exercise. No people in them.
- The knee/heel pain rating was removed at the user's request. Don't bring it back.
- Running and jumping options are marked high impact, not hidden.

# Cardio
- Default goal 150 min a week. Past weeks keep their goal. Heart-rate zones use Karvonen when a resting rate is saved, otherwise a percentage of (220 - age).
- Order advice in the app: short warm-up, weights, then cardio.

# Diary and weekly review
- Weeks run Monday to Sunday. The review is for the week just ended and opens on Monday.
- Rest days in the diary scale that week's workout and cardio goals. They don't change XP or streaks; "Stand down" on the rank page pauses a week.

# Evidence
- Health and training claims need a real, checked source (DOI or official page). Label anything else as an estimate. Not medical advice.
