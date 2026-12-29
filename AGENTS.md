# Dream Fit: rules for coding agents

Personal food, weight and gym tracker for one user, used on one Android phone. Read `README.md` for what each feature does. This file holds the rules that are easy to break.

**This repo is public.** Never commit personal data: names, body stats, health details, diary text, backup files, photos of people, theme pack contents or secrets. That includes tests, screenshots, commit messages and pull request text. Use made-up data.

## How it is built and published
- Plain static PWA: HTML, CSS and JavaScript ES modules. No framework, no build step, no server, no AI calls, no app dependencies. Don't add any without asking.
- Live at https://glenjulio3-arch.github.io/dream/, served by GitHub Pages from `main` (root). **Merging to `main` publishes to the user's phone.** Work on a branch, open a pull request, and merge only when the user says so.
- Always start from `origin/main`. Old `claude/...` branches are finished work. One of them may still be the repo's default branch, so a fresh clone can open a very old version. If `js/` has no `review.js`, you are on the wrong branch.
- Run: `python3 -m http.server`, open http://localhost:8000. Test: `npm test` (Node 20+, no install needed). Tests also run on every pull request.

## Always
- Bump `VERSION` in `sw.js` when any file the app loads changes, or phones keep the old copy. Changes to docs, tests, tools or `.agents/` don't need it.
- Add each new app file to `SHELL` in `sw.js`, exactly once. A missing file breaks offline use. A duplicate breaks installation of the update.
- Keep maths and rules in the pure files (no DOM, no storage; mostly named `*core.js`) with a test. Screens go in the matching UI file.
- Change saved data only through `update()` in `js/store.js`. New fields need a default in `blankState()`, must work with old backups through `migrate()`, and need a check in `stateProblem()` if a bad value could crash a screen.
- Try UI changes at phone width with a fresh profile and with an old backup made of invented data.

## Never
- Never clear, rename or reshape the storage key `dream.v1` or the IndexedDB photo and theme stores. The phone holds the only copy besides the user's backups.
- Never change days already logged, past weekly goals, or XP already earned. `targetLog` and `planLog` exist for this.
- Never delete a food id or an exercise id. Old entries point to them.
- Never tell the user to clear Chrome's site data to get an update. That erases everything. Use More > Check for updates.

## Product decisions that stand
- No AI inside the app. Photo calorie counting is parked: a paid API is over budget.
- No daily weighing of food. Portions use household units (centong, potong, mangkuk), with grams optional.
- No Google Drive sync. Backup is one file, plus daily copies on the phone.
- Videos are YouTube embeds or links. Never download or copy them.
- Every number is traceable: name the source, or mark it `est.`. Don't invent nutrition values, citations or licences. Say "not found" instead.

## Read before you edit (some tools don't load these by themselves)
- Foods, search, flags, Filling label: `.agents/rules/food-data.md`
- Calories, check-in, workouts, cardio, diary, weekly review: `.agents/rules/training-and-targets.md`
- XP, operations, loot, ranks, theme packs: `.agents/rules/game-and-theme.md`
- Skills: `ship-change` (test, pull request, publish) and `add-foods`
