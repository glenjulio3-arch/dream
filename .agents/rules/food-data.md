---
trigger: glob
globs: "data/**, tools/**, js/data.js, js/flags.js, js/filling.js, js/foodcheck.js, js/barcode.js, tests/foods.test.mjs, tests/*.txt"
description: "Where food numbers come from, which files are generated, and how to correct or add foods."
---

# Food data

| File | Foods | Edit it by |
| --- | --- | --- |
| `data/foods.json` | 232 core dishes | Hand, but `build_menus.py` also patches it |
| `data/foods-chains.json` | 470 restaurant, bakery and regional dishes | `tools/src/*_est.txt`, `mcd_my.txt`, `kfc_jp.txt`, then `build_foods.py` |
| `data/foods-menus.json` | 816 pork, Korean BBQ, sushi, seafood, coffee and pastry items | `tools/src/menu_*.txt`, then `build_menus.py` |
| `data/foods-tkpi.json` | 1,045 from the Indonesian table (TKPI 2017) | Never by hand. Corrections go in `tools/src/tkpi_fixes.txt` |
| `data/foods-usda.json` | 5,200 USDA FNDDS | `build_foods.py` |
| `data/foods-packaged.json` | 2,506 Open Food Facts products (ODbL) | `build_packaged.py` |
| `data/retired.json` | 152 hidden duplicates, `{hidden id: kept id}` | `build_menus.py` |

- `python3 tools/build_menus.py` needs no downloads. Before running it: `git checkout data/foods.json data/foods-tkpi.json`, because it patches both files. With no source changes it leaves the repo unchanged.
- `build_foods.py` and `build_packaged.py` need downloads that are not in the repo. Their first lines say which.
- Two visible foods may not share a name; a test checks this. Hide the weaker one through `retired.json`. Never delete it.
- Coverage lists in `tests/*.txt` are dishes that search must find. When a dish is reported missing, add it there and to the source file.
- Unit names must not start with a number, or the app shows "1 1/2 ekor".
- To check a TKPI row: water + protein + fat + carbs + ash should make 100 g, and calories should be about 4 x protein + 9 x fat + 4 x carbs.
- Chains that publish nothing for Indonesia use the same chain's official numbers from another country, labelled with that country. Without those, a recipe estimate marked `est.`.
- Logged meals keep the numbers they were saved with. "Use the new numbers" in an entry updates it.
- Open: GP022 (raw dendeng mujahir) still has an uncertain protein or carbs value. Other `est.` foods may be off too: earlier checks found real errors in that group.
- TKPI is marked "All Rights Reserved" by its publisher. The user knows and chose to keep the repo public with attribution.
