"""Build data/foods-packaged.json: packaged products sold in Indonesia, from Open Food Facts (ODbL).

Source: https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openfoodfacts.org.products.csv.gz
Filter it first (header + rows sold in Indonesia or with an 899 barcode):
  curl -s URL | zcat | awk -F'\\t' 'NR==1 || $42 ~ /Indonesia/ || $1 ~ /^899/' > id.tsv
Then: python3 tools/build_packaged.py id.tsv

Volunteers type these labels in, so only entries whose numbers can be right are kept.
"""
import csv, json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
csv.field_size_limit(10**8)

# Dry snacks, biscuits and noodles are 300+ kcal per 100 g. Lower means someone typed the numbers per serving.
DRY = re.compile(r'\b(biscuits?|biskuit|wafers?|chips|crackers?|cookies?|keripik|kripik|chocolate bar|cokelat batang|noodles?|mie|mi goreng|ramyeon|ramen|cereals?|granola|kacang|peanuts?|cashews?|almonds?|popcorn|candy|candies|permen)\b', re.I)
DRINK = re.compile(r'\b(drink|minuman|juice|jus|water|tea|teh|soda|cola|sprite|fanta|isotonic|pocari)\b|beverages|\bml\b', re.I)
POWDER = re.compile(r'powder|bubuk|instant|sachet|3 ?in ?1|preparations|mix|creamer|whey|protein|gula|sugar|syrup|sirup|biji|bean', re.I)


def num(x):
    try:
        v = float(x)
        return v if v == v and abs(v) != float('inf') else None
    except ValueError:
        return None


def valid_ean(code):
    if not re.fullmatch(r'\d{8}|\d{13}', code) or code.startswith('2'):  # 2... = codes a shop made up
        return False
    d = [int(c) for c in code[:-1]][::-1]
    return (10 - sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(d)) % 10) % 10 == int(code[-1])


def nice(s):
    return re.sub(r'\s+', ' ', s.replace('&quot;', '"').replace('&amp;', '&').replace('&#39;', "'")).strip(' -,.;|')


def key(s):
    return re.sub(r'[^a-z0-9%/]+', ' ', s.lower()).strip()


def full_name(r):
    name, brand = nice(r['product_name']), nice(r['brands'].split(',')[0])
    if name.isupper() or name.islower():
        name = name.title()
    if brand.isupper() and len(brand) > 4 or brand.islower():
        brand = brand.title()
    fold = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
    if brand and fold(brand) not in fold(name):
        name = f'{brand} {name}'
    return name


def problem(r, name):
    if not valid_ean(r['code']): return 'barcode'
    v = [num(r[k]) for k in ('energy-kcal_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g')]
    if any(x is None or x < 0 for x in v): return 'numbers missing'
    kcal, p, f, c = v
    if len(key(r['product_name'])) < 3 or key(name) == key(nice(r['brands'].split(',')[0])): return 'only a brand name'
    if len(key(name)) < 4 or len(name) > 70 or re.search(r'[^\x20-\u024f\u2010-\u2030]', name): return 'name'
    if r['data_quality_errors_tags'].strip(): return 'flagged by Open Food Facts'
    if kcal > 905 or p + f + c > 105: return 'impossible'
    macros = 4 * p + 4 * c + 9 * f
    if kcal == 0 and macros == 0: return 'all zero'
    if abs(kcal - macros) >= 15 and abs(kcal - macros) / max(kcal, macros) > 0.2: return 'calories do not match macros'
    text = f"{name} {r['categories_en']}"
    if DRY.search(text) and kcal < 300: return 'looks typed per serving'
    if DRINK.search(f"{name} {r['quantity']}") and not POWDER.search(text) and kcal > 130: return 'looks typed per bottle'
    return None


def units(r):
    out = []
    ml = bool(re.search(r'ml|\bl\b', f"{r['serving_size']} {r['quantity']}", re.I))
    s, q = num(r['serving_quantity']), num(r['product_quantity'])
    unit = 'ml' if ml else 'g'
    if s and 1 <= s <= 1000 and not (s == 100 and not q):
        out.append([f'serving ({s:g} {unit})', round(s, 1)])
    if q and 5 <= q <= 1000 and q != s:
        out.append([f'whole pack ({q:g} {unit})', round(q, 1)])
    return out or [[f'100 {unit}', 100]]


def main(src):
    rows, dropped, seen = [], {}, set()
    taken = set()
    for p in ('foods.json', 'foods-menus.json', 'foods-chains.json'):
        taken |= {key(f['name']) for f in json.loads((ROOT / 'data' / p).read_text())}
    for p in ('foods-tkpi.json', 'foods-usda.json'):
        taken |= {key(x[1]) for x in json.loads((ROOT / 'data' / p).read_text())['rows']}
    with open(src, encoding='utf-8', errors='replace') as fh:
        data = list(csv.DictReader(fh, delimiter='\t', quoting=csv.QUOTE_NONE))
    data = [{k: (v or '') for k, v in r.items() if k} for r in data]
    data.sort(key=lambda r: (-(num(r['unique_scans_n']) or 0), -(num(r['completeness']) or 0), r['code']))
    for r in data:
        name = full_name(r)
        why = problem(r, name)
        if not why and (key(name) in taken): why = 'name already used'
        if why:
            dropped[why] = dropped.get(why, 0) + 1
            continue
        taken.add(key(name))
        g = lambda k: round(num(r[k]), 1)
        rows.append([f"off_{r['code']}", name, '', 'PACK', g('energy-kcal_100g'), g('proteins_100g'), g('fat_100g'), g('carbohydrates_100g'), units(r), r['code']])
    rows.sort(key=lambda x: x[1].lower())
    out = {'format': 'rows-v1', 'src': {'type': 'off', 'label': 'Open Food Facts {code}, typed from the label by volunteers. Check it against your pack.'}, 'rows': rows}
    (ROOT / 'data' / 'foods-packaged.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(rows), 'kept; dropped:', dropped)


main(sys.argv[1])
