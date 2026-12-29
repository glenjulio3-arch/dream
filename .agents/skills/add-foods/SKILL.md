---
name: add-foods
description: Adds missing dishes or menu items to Dream Fit, or corrects wrong calories and macros. Use when the user names foods, restaurants or brands that are missing, wrong or duplicated in the food search.
---

# Add or correct foods

1. Search the existing data first, including Indonesian and English names. Often the food exists and only needs a synonym (`aka` in the source row, or the synonym groups in `js/data.js`).
2. Look for published numbers in this order: the chain's own Indonesian page, the same chain in another country, a government food table (TKPI, Korean MFDS, Hong Kong CFS, USDA), a product label. Copy numbers exactly and keep the URL.
3. If nothing is published, add up a recipe from USDA ingredients and mark it `est.`. Never present an estimate as official.
4. Put rows in the matching file in `tools/src/`, following the header line there. TKPI corrections go in `tkpi_fixes.txt` with the reason.
5. Run the build script described in `.agents/rules/food-data.md`. Read its "check" lines: they list foods whose calories and macros disagree.
6. Add the dish names to a coverage list in `tests/*.txt` and run `npm test`.
7. Report how many are official, how many are estimates, and what you could not find. Then follow the `ship-change` skill.
