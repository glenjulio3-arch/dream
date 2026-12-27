#!/usr/bin/env python3
"""Build the extra food packs in data/ from source files.

Usage:
  python3 tools/build_foods.py --tkpi <panganku data.json> --fndds <FNDDS survey csv dir>

Outputs (core data/foods.json is left as is):
  data/foods-chains.json  restaurant / chain menu items (official where published, else est.)
  data/foods-tkpi.json    rest of TKPI 2017 (Indonesian food composition table)
  data/foods-usda.json    USDA FNDDS 2021-2023 survey foods (cooked dishes, CC0)

Numbers are copied exactly from the sources, except TKPI misprints corrected in tools/src/tkpi_fixes.txt. per100 is derived (serving value / grams * 100),
so 1 serving of an official item gives back the published number.
"""
import argparse, csv, json, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'src')
ACCESSED = '2026-12-18'


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '_', s).strip('_')[:48]


def r3(x):
    return round(x, 3)


def per100(g, kcal, p, f, c):
    m = 100.0 / g
    return {'kcal': r3(kcal * m), 'p': r3(p * m), 'f': r3(f * m), 'c': r3(c * m)}


def rows(path):
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if line and not line.startswith('#'):
            yield line.split(';')


# ---------------- chains ----------------
def chains():
    out = []
    mcd_url = 'https://www.mcdonalds.com.my/menu/'
    for s, name, variant, serving, k, p, f, c in rows(os.path.join(SRC, 'mcd_my.txt')):
        g = float(re.sub(r'[^\d.]', '', serving))
        ml = serving.endswith('ml')
        full = f"McD {name}" + (f" ({variant})" if variant else '')
        if serving == '100g':  # Ayam Goreng McD is published per 100 g only
            units = [{'u': '100 g', 'g': 100.0}, {'u': 'potong (est. 120 g)', 'g': 120.0}]
        else:
            units = [{'u': variant.lower() if variant else 'serving', 'g': g}]
        out.append({
            'id': 'mcd_' + slug(name + ' ' + variant), 'name': full, 'brand': "McDonald's",
            'aka': "mcd mcdonalds" + (' ml' if ml else ''), 'cui': 'DRINK' if ml else ('ID' if 'Ayam' in name or 'Bubur' in name or 'Nasi' in name else 'WEST'),
            'per100': per100(g, float(k), float(p), float(f), float(c)), 'units': units,
            'src': {'type': 'official', 'country': 'MY',
                    'label': f"McDonald's Malaysia official ({serving}{', ml counted as g' if ml else ''}). Indonesian recipe may differ.",
                    'url': mcd_url + s},
        })
    kfc_url = 'https://www.kfc.co.jp/food-information'
    for name, g, k, p, f, c in rows(os.path.join(SRC, 'kfc_jp.txt')):
        g = float(g)
        out.append({
            'id': 'kfc_' + slug(name), 'name': f"KFC {name}", 'brand': 'KFC', 'aka': 'kfc kentucky',
            'cui': 'WEST', 'per100': per100(g, float(k), float(p), float(f), float(c)),
            'units': [{'u': 'serving', 'g': g}],
            'src': {'type': 'official', 'country': 'JP',
                    'label': f"KFC Japan official nutrition table, 2026-11-25 ({g:g} g edible). Indonesian recipe may differ.",
                    'url': kfc_url},
        })
    for brand, cui, name, unit, g, k, p, f, c, aka in rows(os.path.join(SRC, 'chains_est.txt')):
        g = float(g)
        out.append({
            'id': 'est_' + slug(brand + ' ' + name), 'name': name, 'brand': brand,
            'aka': (aka + ' ' + brand).strip().lower(), 'cui': cui,
            'per100': per100(g, float(k), float(p), float(f), float(c)),
            'units': [{'u': unit, 'g': g}],
            'src': {'type': 'est', 'label': f"Estimate for {brand} (typical recipe and portion, not official)"},
        })
    for name, unit, g, k, p, f, c, aka in rows(os.path.join(SRC, 'bakery_est.txt')):
        g = float(g)
        out.append({
            'id': 'est_' + slug(name), 'name': name, 'aka': aka.lower(), 'cui': 'SNACK',
            'per100': per100(g, float(k), float(p), float(f), float(c)), 'units': [{'u': unit, 'g': g}],
            'src': {'type': 'est', 'label': 'Estimate (typical recipe and piece size, not official)'},
        })
    for cui, name, unit, g, k, p, f, c, aka in rows(os.path.join(SRC, 'dishes_est.txt')):
        g = float(g)
        out.append({
            'id': 'est_' + slug(name), 'name': name, 'aka': aka.lower(), 'cui': cui,
            'per100': per100(g, float(k), float(p), float(f), float(c)), 'units': [{'u': unit, 'g': g}],
            'src': {'type': 'est', 'label': 'Estimate (typical Jakarta recipe and portion, not official)'},
        })
    return out


# ---------------- TKPI ----------------
TKPI_UNITS = {  # category -> (unit, grams); grams are estimates, user-editable in the app
    'Sayuran': ('mangkuk kecil', 100), 'Ikan/Kerang/Udang dll': ('potong sedang', 50),
    'Kacang-Kacangan': ('potong / sdm', 25), 'Serealia': ('porsi', 100), 'Buah': ('buah sedang', 100),
    'Daging': ('potong sedang', 50), 'Umbi Berpati': ('potong / buah', 100), 'Bumbu': ('sdt', 5),
    'Telur': ('butir', 55), 'Konfeksioneri': ('buah / potong', 15), 'Minyak/Lemak': ('sdm', 10),
    'Susu': ('gelas', 200), 'Minuman Non Alkohol': ('gelas', 200),
}


def tkpi(path, skip_codes):
    out = []
    for x in json.load(open(path, encoding='utf-8')):
        code = x['Kode']
        if code in skip_codes:
            continue
        vals = [x.get(k) for k in ('Energy', 'Protein', 'Fat', 'CHO')]
        if not all(isinstance(v, (int, float)) for v in vals):
            continue
        raw = x['Tipe Bahan'].startswith('Mentah')
        u, g = TKPI_UNITS.get(x['Kategori'], ('porsi', 100))
        name = re.sub(r'\s+', ' ', x['Nama']).strip()
        if x['Kategori'] == 'Susu' and 'bubuk' in name.lower():
            u, g = 'sendok makan', 8  # powder is spooned, not poured (estimate)
        out.append({
            'id': 'tkpi_' + code.lower(), 'name': name, 'aka': x['Kategori'].lower(),
            'cui': 'BASIC' if raw else 'ID',
            'per100': {'kcal': float(vals[0]), 'p': float(vals[1]), 'f': float(vals[2]), 'c': float(vals[3])},
            'units': [{'u': u, 'g': float(g)}],
            'src': {'type': 'tkpi', 'code': code, 'label': f"TKPI 2017 {code} ({name})"},
        })
    return out


# ---------------- USDA FNDDS ----------------
SKIP_CATS = {'9002', '9004', '9006', '9007', '9008', '9010', '9012', '9202', '9204', '9402', '9404', '9602',
             '7702', '7704', '9999'}
KW = [
    ('JP', r'sushi|teriyaki|miso|tempura|udon|soba|ramen|sukiyaki|yakitori|tonkatsu|edamame|japanese|wasabi|seaweed|nori|tofu, fried'),
    ('KR', r'korean|kimchi|bulgogi|bibimbap|kalbi|galbi'),
    ('IN', r'indian|curry|biryani|tikka|masala|samosa|naan|dal\b|dhal|paneer|tandoori|chapati|roti|pakora|korma|vindaloo'),
    ('ASIA', r'\bpho\b|vietnamese|thai|pad thai|satay|filipino|adobo|pancit|lumpia|spring roll|laksa|rendang'),
    ('CN', r'chinese|lo mein|chow mein|chow fun|fried rice|egg roll|wonton|dumpling|sweet and sour|kung pao|general tso|orange chicken|egg foo|moo shu|szechuan|hunan|chop suey|dim sum|bao|potsticker|mongolian|lo/chow'),
]
DRINK_CATS = {'1202', '1204', '1206', '1208', '1402', '1902', '7002', '7004', '7006', '7008', '7102', '7104', '7106',
              '7202', '7204', '7206', '7208', '7220', '7302', '7304', '7502', '7504', '7506', '7802', '7804',
              '1002', '1004', '1006', '1008', '9802'}
SNACK_CATS = {'5002', '5004', '5006', '5008', '5202', '5204', '5402', '5404', '5502', '5504', '5506', '5702', '5704',
              '5802', '5804', '5806', '8802', '8806'}
BASIC_PREFIX = ('16', '18', '20', '22', '24', '26', '28', '40', '42', '60', '64', '68', '80', '84', '88')


def usda_cui(desc, cat):
    d = desc.lower()
    for cui, rx in KW:
        if re.search(rx, d):
            return cui
    if cat in DRINK_CATS:
        return 'DRINK'
    if cat in SNACK_CATS:
        return 'SNACK'
    if cat.startswith(BASIC_PREFIX):
        return 'BASIC'
    return 'WEST'


def usda(d):
    cats = {r['wweia_food_category']: r['wweia_food_category_description'] for r in csv.DictReader(open(os.path.join(d, 'wweia_food_category.csv')))}
    foods = {r['fdc_id']: r for r in csv.DictReader(open(os.path.join(d, 'food.csv'))) if r['food_category_id'] not in SKIP_CATS}
    want = {'208': 'kcal', '203': 'p', '204': 'f', '205': 'c'}  # this release uses nutrient numbers
    nut = {}
    for r in csv.DictReader(open(os.path.join(d, 'food_nutrient.csv'))):
        k = want.get(r['nutrient_id'])
        if k and r['fdc_id'] in foods:
            nut.setdefault(r['fdc_id'], {})[k] = float(r['amount'])
    portions = {}
    for r in csv.DictReader(open(os.path.join(d, 'food_portion.csv'))):
        if r['fdc_id'] in foods and float(r['gram_weight'] or 0) > 0 and 'not specified' not in r['portion_description'].lower():
            portions.setdefault(r['fdc_id'], []).append((int(r['seq_num'] or 0), r['portion_description'], float(r['gram_weight'])))
    codes = {r['fdc_id']: r['food_code'] for r in csv.DictReader(open(os.path.join(d, 'survey_fndds_food.csv')))}
    out = []
    for fid, f in foods.items():
        n = nut.get(fid, {})
        if len(n) < 4:
            continue
        ps = sorted(portions.get(fid, []))[:3]
        units = [{'u': desc[:40], 'g': g} for _, desc, g in ps] or [{'u': 'serving (est. 100 g)', 'g': 100.0}]
        cat = f['food_category_id']
        out.append({
            'id': 'usda_' + codes.get(fid, fid), 'name': f['description'], 'aka': cats.get(cat, '').lower(),
            'cui': usda_cui(f['description'], cat), 'per100': {k: n[k] for k in ('kcal', 'p', 'f', 'c')},
            'units': units,
            'src': {'type': 'usda', 'code': codes.get(fid, fid), 'label': f"USDA FNDDS 2021-2023, food code {codes.get(fid, fid)}"},
        })
    out.sort(key=lambda x: x['name'])
    return out


def fix_tkpi(rows_):
    """Correct misprinted TKPI rows from tools/src/tkpi_fixes.txt. Safe to run twice."""
    by = {r[9]: r for r in rows_}
    for code, k, p, f, c, note in rows(os.path.join(SRC, 'tkpi_fixes.txt')):
        by[code][4:8] = [float(k), float(p), float(f), float(c)]
        by[code][10:] = [note]


def compact(data, src_type, label):
    """Row format, expanded by js/data.js: [id, name, aka, cui, kcal, p, f, c, [[unit, g], ...], code, note?]."""
    rows = [[f['id'], f['name'], f['aka'], f['cui'], f['per100']['kcal'], f['per100']['p'], f['per100']['f'], f['per100']['c'],
             [[u['u'], u['g']] for u in f['units']], f['src']['code']] for f in data]
    return {'format': 'rows-v1', 'src': {'type': src_type, 'label': label}, 'rows': rows}


def write(name, data):
    p = os.path.join(ROOT, 'data', name)
    with open(p, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
    if isinstance(data, dict):
        data = data.get('rows', data)
    print(f"{name}: {len(data)} foods, {os.path.getsize(p) // 1024} KB")


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--tkpi', required=True)
    ap.add_argument('--fndds', required=True)
    a = ap.parse_args()
    core = json.load(open(os.path.join(ROOT, 'data', 'foods.json'), encoding='utf-8'))
    skip = {f['src'].get('code') for f in core if f['src'].get('type') == 'tkpi'}
    write('foods-chains.json', chains())
    tk = compact(tkpi(a.tkpi, skip), 'tkpi', 'TKPI 2017 {code}')
    fix_tkpi(tk['rows'])
    write('foods-tkpi.json', tk)
    write('foods-usda.json', compact(usda(a.fndds), 'usda', 'USDA FNDDS 2021-2023, food code {code}'))
