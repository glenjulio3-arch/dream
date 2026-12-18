# Dream Fit

Personal food, weight and gym tracker. A plain static PWA (HTML/CSS/JS modules, no build step, no AI, no server). All personal data stays in the phone's browser storage; backups are JSON files you share to Google Drive or download.

## What's in the MVP
- **Food log**: 232 foods (Indonesian, Western, Japanese, Korean, Chinese, Indian, snacks, drinks, basics) in household units (centong, potong, mangkuk, tusuk…) with editable grams. 99 values come from TKPI 2017; the rest are marked *est.* (typical-recipe estimates). Barcode scan via Open Food Facts, custom foods from labels, saved meals, repeat yesterday.
- **Targets**: Mifflin-St Jeor × activity, 0.7%/week loss by default (capped at 1%), protein minimum 120 g, never below resting energy. Every 2 weeks the app offers a maintenance estimate from your own intake and weight trend.
- **Weight & waist**: smoothed trend chart, weekly rate, warning if loss is faster than 1%/week.
- **Training**: 3/4/5-day templates (4 default), set/rep/weight logging, double progression, swap button with knee/foot-friendly alternatives, pain flag, deload every 5 weeks, elliptical/bike cardio.
- **Guides**: 42 exercises with pictures and steps from free-exercise-db (public domain), knee/foot notes, YouTube links/embeds from E3 Rehab, Squat University, Jeff Nippard and Renaissance Periodization (embed only, nothing downloaded).
- **Safety of data**: persistent-storage request, weekly backup reminder, one-tap share/download backup, restore.

## Run / test
Any static server works: `python3 -m http.server` then open http://localhost:8000.
Unit tests: `npm test` (Node 20+, no dependencies).

When you change any file, bump `VERSION` in `sw.js` so installed phones pick up the update.

## Sources & licences
- TKPI 2017 (Tabel Komposisi Pangan Indonesia, Kemenkes RI) values via panganku.org, used for personal tracking with attribution.
- Open Food Facts (ODbL), queried live per barcode.
- free-exercise-db (Unlicense) images and instructions.
- Not medical advice.
