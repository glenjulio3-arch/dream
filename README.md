# Dream Fit

Personal food, weight and gym tracker. A plain static PWA (HTML/CSS/JS modules, no build step, no AI, no server). All personal data stays in the phone's browser storage; backups are JSON files you share to Google Drive or download.

## What's in the MVP
- **Food log**: 6,947 foods in household units (centong, potong, mangkuk, slice…) with editable grams. Every food shows its source: the original 232-item core list (99 TKPI, 133 *est.*), the rest of TKPI 2017 (1,045), USDA FNDDS cooked dishes (5,200, US household measures), and 470 Jakarta restaurant, bakery and regional dishes (Arab-Indonesian, Padang, Betawi, Javanese, Sundanese, Manado, Makassar, Bali, Chinese-Indonesian, street food). Chain items use official numbers where the chain publishes them (McDonald's Malaysia, KFC Japan; labelled with the country, Indonesian recipes may differ); everything else is marked *est.*. Search tolerates misspellings, knows Indonesian/English synonyms (ayam = chicken, sop = sup, mandhi = mandi…), falls back to closest matches, has a Restaurants filter, and offers ⚡ Quick add (name + kcal + protein) when nothing matches. Barcode scan via Open Food Facts, custom foods from labels, saved meals, repeat yesterday. 2,506 packaged products sold in Indonesia are built in, so their barcodes work offline. **My foods** edits or deletes your own entries; labels and barcode results are checked for impossible numbers. Logged meals keep the numbers they were saved with.
- **How sure is it?** (`js/accuracy.js`) The day's total shows a rough range from assumed error sizes (estimated foods ±20%, tables ±10%, labels ±5%, unweighed portions ±15%). **Usual foods** lists the foods with the most uncertain calories, to weigh once or twice.
- **Full days** (`js/daycore.js`): averages, plateau and check-in use days marked "Done logging", or with 2+ meals and at least 60% of formula maintenance. XP still only needs 2+ meals.
- **Targets**: Mifflin-St Jeor × activity, 0.7%/week loss by default (capped at 1%), protein minimum 120 g, never below resting energy. A check-in every 2 weeks (first after 3 weeks, because early loss is mostly water) moves maintenance towards your own trend by at most 150 kcal.
- **Weight & waist**: smoothed trend chart, weekly rate, warning if loss is faster than 1%/week.
- **Training**: 3/4/5-day templates (4 default), set/rep/weight logging, double progression, swap button (finished sets stay), added exercises, rest timer, seat/machine notes, editing and adding past workouts, lighter weights after time off, optional lighter week after 5 trained weeks, weekly tuning of sets and cardio from last week's log (`js/tunecore.js`), a "Why this plan" page with the studies (`js/evidence.js`), elliptical/bike cardio.
- **Guides**: 42 exercises with pictures and steps from free-exercise-db (public domain), knee/foot notes, YouTube links/embeds from E3 Rehab, Squat University, Jeff Nippard and Renaissance Periodization (embed only, nothing downloaded).
- **Safety of data**: persistent-storage request, weekly backup reminder, one-tap share/download backup in one file (app data, theme pictures, meal and progress photos), daily copies on the phone for the last 7 days, an optional backup file that Chrome rewrites about once a day, restore with undo. Damaged data opens a recovery screen instead of being overwritten, two open windows stay in sync, and the app redraws when the day changes.

## Game layer (step 3)
- **XP and levels** worked out from your logs: 2+ meals logged, protein minimum, calories within ±10% of target, weigh-in, clean sweep of all four, workouts (first 6 per week), 20+ min cardio, new best lifts (estimated 1RM, max 3 per workout). Eating far under target earns nothing.
- **Pacing for motivation**: fast early levels (about 5 in week one), then a gently rising curve (~L10 at 3 weeks, ~L20 at 3 months, ~L30 at 9 months). Variable "supply cache" bonus on about 1 in 3 active days (+15/+25/+50, rare +100, fixed by date). 66-day campaign with rewards at days 7, 21, 40 and 66. Instant "+XP" and new-commendation toasts, animated promotion pop-up.
- **Weekly streaks** (Mon-Sun): held with (training days − 1, min 2) workouts and 4 logged days. Past weeks keep the goal they had when you change your training days (`planLog`). Missing a week uses a shield (start with 1, +1 per 4 held weeks, max 2). "Stand down" pauses a week for sickness or travel. XP and levels are never taken away.
- **Ranks, missions, commendations** in an original covert "serpent cell" theme.
- **Weekly operations**: 3 side quests each Monday (one training, one food, one other) from a pool of 9, fixed by the week with one free swap. +30 XP and a gear drop each, +30 for all three (last drop at least Fine). No op asks for more workouts than the plan or for eating less; unfinished ops cost nothing.
- **Armoury**: 32 original cosmetic items in helm/armour/cloak/weapon (62% standard, 28% fine, 8% master-crafted, 2% artefact; drops pick items you don't own; a rarity you own completely becomes +10 XP salvage) and 10 relics. Equip one per slot; shown around the emblem on the rank page.
- **Worlds liberated**: every 5 kg down on the smoothed trend (best so far, never taken back) frees a sector on the campaign map: +50 XP and that sector's relic. No bonus for losing faster.
- **Attributes**: Strength (strength sessions within the weekly cap, new bests), Endurance (cardio, max 60 min/day), Discipline (days logged, weigh-ins, held weeks, ops), Cunning (days on target, protein days). Level n→n+1 costs 5n points; they never go down.
- **Theme packs**: rename ranks, labels and quotes and add your own pictures (avatar, card background, promotion picture, one per rank) under More › Theme & pictures. Packs live only on the phone (text in app storage, pictures in IndexedDB) and inside your own backup files; they are never part of this repo.

### Theme pack file format
One JSON file: `{"app":"dream-theme-pack","version":1,"text":{...},"images":{...}}`.
- `text.name` (≤60 chars), `text.title` (≤40), `text.ranks` `[[minLevel, "Name"], ...]`, `text.quotes` `["...", ...]` (≤200, one shown per day and on promotion), `text.badges` `{badgeId: "Name"}`, `text.labels` `{key: "Text"}` with keys `xp level streak shields missions thisWeek badges record log protein onTarget weigh workout workout2 cardio pr week levelUp sweep cache campaign newBadge ops op opsAll loot armoury salvage sectors sector stats str end dis cun`.
- `text.items` `{itemId: "Name"}` and `text.sectors` `["Name", ...]` (in map order) rename gear and sectors; item ids are listed in `js/gear.js`.
- `text.style` (optional) `{bg, card, accent, gold, steel}` as `#rrggbb`. A colour is skipped if text on it would be hard to read (body text under 7:1, accents under 4.5:1).
- `images`: slots `avatar`, `banner`, `levelup`, `texture` (small tile repeated behind the game card), `rank_<minLevel>`, `item_<itemId>` (e.g. `item_h_hood`); values `data:image/(png|jpeg|webp|gif);base64,...`. Anything else is ignored.

## Diary
Short dated notes (medical, pain, sick, sleep, travel, eating out, win, other) from the Today screen or `#/diary`, stored on the phone and in backups. An entry can set "no exercise for N days". The weekly review lists the week's entries, scales the workout and cardio goals to the days left (goal × free days / 7), and can print them on page 1 of the AI-review PDF. Rest days don't touch XP or streaks; "Stand down" on the rank page does that, and the diary card offers it for weeks with 3+ rest days. The training reminder goes quiet on rest days.


## Planning what to eat

- **What fits now** (`#/fits`): foods you eat, saved meals and new ideas ranked by protein, how well a normal portion uses the calories left for this meal, how often you log them and how filling they are (`js/fitscore.js`). Over target it shows lighter foods and never tells you to skip meals.
- **Plate or recipe** (`#/build`): add ingredients with a running total, then log them as separate items or save a recipe with servings and an optional cooked weight. Editing a recipe doesn't change days already logged.
- **Week budget** (`#/week`): fully logged days against their targets. A planned bigger day is paid for by the other days of its week, but never below resting energy; what can't be moved is shown as a small slowdown.
- **Maintenance weeks** (`#/week`): one or two weeks at maintenance. Goal dates move back, and the plateau check, weekly review and 2-week check-in allow for them. Studies show about the same fat loss with or without diet breaks ([Poon 2025](https://doi.org/10.1093/nutrit/nuad168), 12 trials), with less hunger in one trial ([Peos 2021](https://doi.org/10.1371/journal.pone.0247292)).

## Food flags
Rule-based, no AI (`js/flags.js`). **⚠ Low value**: lots of calories for little protein (sugary drinks, gorengan, pastries, chips, fries, sweets). **◐ Watch**: fine in a normal portion but easy to overdo (fried mains, santan dishes, instant noodles, big fast-food portions, oils). A curated keyword list is checked first; everything else uses protein share of calories and energy density. Protein-rich foods (≥30% of kcal from protein) are never flagged. Each flag has a swap tip; where the swap is a food in the list, the saving is shown as an estimate. Flags show in search results, the food sheet and the weekly review. Logging stays allowed and nothing changes XP.

**? Check numbers** marks TKPI foods whose calories disagree with their own protein, fat and carbs by more than 25% (`kcalMismatch`). None are left: 32 misprinted TKPI rows are corrected in `tools/src/tkpi_fixes.txt`, with the reason for each, and the food sheet shows what was changed. Dried tea, bay leaf and lamtoro leaf keep their published calories, which are lower or higher than 4/9/4 because of their fibre. USDA drinks and sweeteners are left out because alcohol and sugar-free sweeteners explain their gap.

## Filling label
High / Medium / Low fullness per calorie for solid foods (`js/filling.js`), shown in search and on the food sheet; search can sort by it. It is an estimate from calories, protein and fat: the "Fullness Factor" equation (US patent 7620531) without its fibre term, because the food list has no fibre. Against 31 foods from Holt et al. 1995 the rank correlation was 0.65. The High/Medium/Low cut-offs are our own. Boiled potato, popcorn and sweetened yogurt follow the study instead of the equation. Foods flagged Low value or Watch are never High. Drinks, condiments, foods listed by dry weight and quick adds get no label.

## Food feedback
Fixed rules, no AI: protein minimum (with quick high-protein picks to log), over target (no "make up for it" advice), below resting energy, under target, fat share over 40%, low carbs on a training day, big low-protein meal, 150+ kcal of sweet drinks, and a 7-day average.

## Google Drive sync: skipped for now
The one-tap backup already sends a file to Drive. Real two-way sync would need a Google Cloud project with an OAuth client and consent screen set up by you, a Google sign-in pop-up roughly every hour (browser-only apps get short-lived tokens), and merge logic, all for a single phone with nothing to sync with. Worth revisiting if you start using a second device.

## Run / test
Any static server works: `python3 -m http.server` then open http://localhost:8000.
Unit tests: `npm test` (Node 20+, no dependencies). They also run on every pull request (`.github/workflows/test.yml`).

When you change any file, bump `VERSION` in `sw.js` so installed phones pick up the update.

## Sources & licences
- TKPI 2017 (Tabel Komposisi Pangan Indonesia, Kemenkes RI) values via panganku.org, with corrections (see Food flags), used for personal tracking with attribution.
- USDA FoodData Central, FNDDS 2021-2023 survey foods (public domain / CC0), October 2024 release.
- McDonald's Malaysia product pages and KFC Japan nutrition table (2026-11-25), copied exactly; URL kept on each item.
- Open Food Facts (© contributors, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)): `data/foods-packaged.json` is an extract of 2,506 products sold in Indonesia (December 2026 export, filtered by `tools/build_packaged.py`; that file stays under the ODbL). Other barcodes are looked up live.

Food packs are generated by `tools/build_foods.py` (chain numbers live in `tools/src/*.txt`). The core list stays in `data/foods.json`; the packs load after start-up.

Pork, Korean BBQ, sushi, Jakarta seafood, Shihlin, Kopi Kenangan, cake and pastry foods are in `data/foods-menus.json`, generated by `tools/build_menus.py` from `tools/src/menu_*.txt` (Korean MFDS values, Kura Sushi USA and Wasabi UK tables, Hong Kong CFS lab values, Chateraise Japan, Paris Baguette US, Tous les Jours US and Starbucks Singapore tables, Kenangan Coffee Singapore calories, USDA SR Legacy, and recipes added up from USDA ingredients, marked *est.*). The same script writes `data/retired.json`: duplicate foods that are hidden from search but still open from old diary entries. A test fails if two visible foods share a name.
- free-exercise-db (Unlicense) images and instructions.
- Not medical advice.

## Look (skin)

More > Game layer > Look switches between Plain, Subtle (default) and Full. All styling is original CSS and SVG. Heading font: Chakra Petch (SIL Open Font License, see `fonts/OFL.txt`).
