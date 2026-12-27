#!/usr/bin/env python3
"""Menu pack (pork, Korean BBQ, sushi, Jakarta seafood, Shihlin, Kopi Kenangan, cakes and pastries), plus the duplicate list.

  python3 tools/build_menus.py [--sr <unzipped USDA SR Legacy csv dir>]

Reads tools/src/menu_*.txt. Writes:
  data/foods-menus.json  new foods
  data/foods.json        a few core foods get better-sourced values (same id, so old diary entries still open)
  data/foods-tkpi.json   household units for TKPI foods that replace an estimate, and corrected misprints
  data/retired.json      {duplicate id: id to use instead}; hidden from search, still opens from old entries
--sr is only needed after adding an ingredient: it refreshes tools/src/menu_ingredients_values.txt.
"""
import argparse, collections, csv, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_foods import ROOT, SRC, fix_tkpi, per100, rows, slug, write

NAMES = {  # ingredient key -> readable name, where the key itself is not clear
    'porkbelly_raw': 'raw pork belly', 'porkground': 'minced pork', 'porkshoulder': 'roast pork shoulder', 'porkblade': 'pork shoulder',
    'porkbraised': 'braised pork', 'porkloin': 'pork loin', 'porktender': 'lean pork', 'backrib': 'pork back rib meat', 'sparerib': 'pork rib meat',
    'sparerib_roast': 'pork rib meat', 'porkleg': 'roast pork leg', 'porkfat': 'pork fat', 'porkskin': 'crispy pork skin', 'liver': 'pork liver',
    'intestine': 'pork intestine', 'ear': 'pork ear', 'foot': 'pork trotter', 'beefground': 'beef', 'beeflean': 'lean beef', 'chthigh': 'chicken thigh',
    'chbreast': 'chicken breast', 'surimi': 'crab stick', 'tunacan': 'canned tuna', 'roe': 'fish roe', 'eggraw': 'egg', 'eggfried': 'fried egg',
    'omelet': 'egg omelette', 'tofufried': 'fried tofu', 'soy': 'soy sauce', 'sesameoil': 'sesame oil', 'creamcheese': 'cream cheese',
    'noodleegg': 'cooked egg noodles', 'ricenoodle': 'cooked rice noodles', 'rice': 'cooked rice', 'pasta': 'cooked pasta', 'pickradish': 'pickled radish',
    'greenbean': 'green beans', 'soysprout': 'soybean sprouts', 'oystermush': 'mushrooms', 'mustardgreen': 'pickled mustard greens', 'redpepper': 'red pepper',
    'spleaves': 'steamed leaves', 'oystersauce': 'oyster sauce', 'fishsauce': 'fish sauce', 'bbqsauce': 'barbecue sauce', 'hotsauce': 'chili sauce',
    'tempurashrimp': 'fried battered shrimp', 'foiegras': 'foie gras', 'condensed': 'condensed milk', 'redbean': 'sweet red bean', 'coconutmilk': 'coconut milk',
    'panko': 'breadcrumbs', 'bun': 'bread roll', 'crabmeat': 'crab meat', 'snappercooked': 'cooked fish (snapper)', 'grouper': 'cooked fish (grouper)', 'carp': 'cooked fish (carp, closest to gurame)',
    'duckegg': 'duck egg', 'beansproutfried': 'fried bean sprouts', 'bittergourd': 'bitter melon', 'pumpkinleaves': 'boiled pumpkin leaves', 'kangkung': 'water spinach',
    'sweetpotato': 'sweet potato', 'chickenskinfried': 'fried chicken skin', 'chocsyrup': 'chocolate sauce', 'malt': 'malt powder', 'semisweet': 'chocolate',
    'whitechoc': 'white chocolate', 'almondpaste': 'almond paste', 'puffpastry': 'puff pastry', 'palmsugar': 'palm sugar', 'applefill': 'apple filling',
    'pisang': 'banana', 'yolk': 'egg yolk', 'squidfried': 'fried floured squid', 'squidcooked': 'cooked squid (cuttlefish)', 'lemonjuice': 'lemon juice', 'somen': 'cooked wheat vermicelli', 'espresso': 'coffee', 'bokchoy': 'pak choi', 'gomadressing': 'sesame dressing', 'mayo': 'mayonnaise',
}
# Core foods that keep their id but take the new values (row name -> core id).
CORE = {'Sushi salmon nigiri': 'sushi_salmon', 'Sushi roll (maki, average)': 'sushi_roll', 'Tonkotsu ramen': 'ramen_tonkotsu', 'Shoyu ramen': 'ramen_shoyu'}


# Published per-serving tables in menu_official.txt: source key -> (brand, number order, src)
OFFICIAL = {
    'CJ': ('Chateraise', 'kpfc', {'type': 'official', 'country': 'JP', 'url': 'https://www.chateraise.co.jp/',
           'label': 'Chateraise Japan official, per piece, seen Dec 2026. Grams are our estimate. Indonesian shops may differ.'}),
    'CJ2': ('Chateraise', 'kpfc', {'type': 'official', 'country': 'JP', 'url': 'https://arisanfit.com/chateraise-calories',
            'label': 'Chateraise Japan values as listed by arisanfit.com, Nov 2026. Grams are our estimate. Indonesian shops may differ.'}),
    'PB': ('Paris Baguette', 'kfcp', {'type': 'official', 'country': 'US', 'url': 'https://parisbaguette.com/wp-content/uploads/2026/09/2026-Fall-Nutrition-Chart-US.pdf',
           'label': 'Paris Baguette US official, per serving, fall 2026. Grams are our estimate. Indonesian shops may differ.'}),
    'TLJ': ('Tous les Jours', 'kfcp', {'type': 'official', 'country': 'US', 'url': 'https://www.tljus.com/menus',
            'label': 'Tous les Jours US official, per serving, seen Dec 2026. Indonesian shops may differ.'}),
    'SBX': ('Starbucks', 'kpfc', {'type': 'official', 'country': 'SG', 'url': 'https://www.starbucks.com.sg/',
            'label': 'Starbucks Singapore official, per piece, seen Dec 2026. Indonesian shops may differ.'}),
}


def split_units(first, g, extra):
    out = [{'u': first, 'g': round(float(g), 1)}]
    for x in filter(None, extra.split('|')):
        u, v = x.rsplit(':', 1)
        out.append({'u': u, 'g': float(v)})
    return out


def ingredient_values(sr):
    path = os.path.join(SRC, 'menu_ingredients_values.txt')
    if sr:
        want = {k: i for k, i in rows(os.path.join(SRC, 'menu_ingredients.txt'))}
        ids = set(want.values())
        desc = {r['fdc_id']: r['description'] for r in csv.DictReader(open(os.path.join(sr, 'food.csv'))) if r['fdc_id'] in ids}
        nut = collections.defaultdict(dict)
        for r in csv.DictReader(open(os.path.join(sr, 'food_nutrient.csv'))):
            if r['fdc_id'] in ids and r['nutrient_id'] in ('1008', '1003', '1004', '1005'):
                nut[r['fdc_id']][r['nutrient_id']] = r['amount']
        with open(path, 'w') as fh:
            fh.write('# Generated by build_menus.py --sr from USDA SR Legacy (April 2018, public domain). key;FDC id;kcal;protein;fat;carbs;description\n')
            for k, i in want.items():
                fh.write(';'.join([k, i] + [nut[i][n] for n in ('1008', '1003', '1004', '1005')] + [desc[i].replace(';', ',')]) + '\n')
    vals, ids = {}, {}
    for k, i, *n, d in rows(path):
        vals[k] = tuple(map(float, n)); ids[k] = (i, d)
    return vals, ids


def total(vals, text):
    """'rice 200,salmon 90' -> (grams, (kcal, p, f, c), [(key, grams)])"""
    items = [(x.rsplit(' ', 1)[0].strip(), float(x.rsplit(' ', 1)[1])) for x in text.split(',')]
    n = [sum(vals[k][j] * g / 100 for k, g in items) for j in range(4)]
    return sum(g for _, g in items), n, items


def build(sr):
    vals, ids = ingredient_values(sr)
    for k, shown, spec in rows(os.path.join(SRC, 'menu_mixes.txt')):
        NAMES[k] = shown
        vals[k] = tuple(map(float, spec[1:].split('/'))) if spec[0] == '=' else tuple(total(vals, spec)[1])
    out = []

    def add(cui, name, units, g, n, aka, src, brand=None):
        f = {'id': 'mn_' + slug(name if not brand else f'{brand} {name}'), 'name': name, 'aka': aka.lower(), 'cui': cui,
             'per100': per100(g, *n), 'units': units, 'src': src}
        if brand:
            f['brand'] = brand
        out.append(f)
        return f

    core_new = {}
    mf_url = 'https://www.haniseoul.com/services/korean-food-calories'
    for name, u, g, k, p, f, c, aka, extra, cid in rows(os.path.join(SRC, 'menu_mfds.txt')):
        x = add('KR', name, split_units(u, g, extra), float(g), (float(k), float(p), float(f), float(c)), aka + ' korean',
                {'type': 'lab', 'tag': 'Korea MFDS', 'label': 'Korean food ministry (MFDS) K-FIND food database, via HaniSeoul. Restaurants vary.', 'url': mf_url})
        if cid:
            core_new[cid] = x
    for cui, name, u, g, k, c, p, f, aka, extra in rows(os.path.join(SRC, 'menu_mfds2012.txt')):
        add(cui, name, split_units(u, g, extra), float(g), (float(k), float(p), float(f), float(c)), aka + (' korean' if cui == 'KR' else ''),
            {'type': 'lab', 'tag': 'Korea MFDS', 'label': 'Korea Food & Drug Administration restaurant food nutrition booklet, 2012. Restaurants vary.',
             'url': 'https://www.foodsafetykorea.go.kr/upload/mkisna/2012.pdf'})
    for name, u, g, k, p, f, c, aka in rows(os.path.join(SRC, 'menu_cfs_hk.txt')):
        g = float(g)
        add('CN', name, split_units(u, g, ''), 100, (float(k), float(p), float(f), float(c)), aka + ' pork hong kong',
            {'type': 'lab', 'tag': 'HK CFS', 'label': 'Hong Kong Centre for Food Safety lab analysis (per 100 g). Portion grams are our estimate.',
             'url': 'https://www.cfs.gov.hk/english/programme/programme_rafs/programme_rafs_n_01_01_nvic.html'})
    for name, u, g, pcs, k, f, c, p, aka in rows(os.path.join(SRC, 'menu_kura_us.txt')):
        g = float(g)
        n = (float(k), float(p), float(f), float(c))
        units = [{'u': 'plate (2 pcs)' if pcs == '2' else u, 'g': g}] + ([{'u': 'buah', 'g': g / 2}] if pcs == '2' else [])
        note = '2 pieces per plate and the grams are our assumption.' if pcs == '2' else 'Grams are our estimate.'
        cui = 'SNACK' if 'es krim' in aka or name == 'Warabimochi' else 'JP'
        kind = 'sushi' if cui == 'JP' and 'mie' not in aka.split() else 'jepang'
        x = add(cui, name, units, g, n, f'{aka} {kind}'.strip(),
                {'type': 'official', 'country': 'US', 'label': f'Kura Sushi USA official, per serving, 2025-12-31. {note} Other restaurants may differ.',
                 'url': 'https://kurasushi.com/menu/31.12.2025-nutrition.pdf'}, 'Kura Sushi')
        if name in CORE:
            core_new[CORE[name]] = x
    for cui, name, u, g, k, f, c, p, aka in rows(os.path.join(SRC, 'menu_wasabi_uk.txt')):
        add(cui, name, split_units(u, g, ''), 100, (float(k), float(p), float(f), float(c)), aka + ' sushi jepang' if cui == 'JP' else aka,
            {'type': 'official', 'country': 'UK', 'label': f'Wasabi (UK chain) official, Nov 2025 ({g} g portion). Other restaurants may differ.',
             'url': 'https://www.wasabi.uk.com/wp-content/uploads/2025/11/WAS_Nutritional_Guide_181125v2.pdf'}, 'Wasabi UK')
    for cui, name, u, g, key, aka, extra, note in (r[:8] for r in rows(os.path.join(SRC, 'menu_usda.txt'))):
        add(cui, name, split_units(u, g, extra), 100, vals[key], aka,
            {'type': 'usda', 'code': 'FDC ' + ids[key][0], 'label': f'USDA SR Legacy, FDC {ids[key][0]}. {note}'.strip()})
    for code, cui, name, u, g, a, b, c, d, aka, extra in rows(os.path.join(SRC, 'menu_official.txt')):
        brand, order, src = OFFICIAL[code]
        v = dict(zip(order, map(float, (a, b, c, d))))
        add(cui, name, split_units(u, g, extra), float(g), [v[k] for k in 'kpfc'], aka + ' bakery cake pastry kue', dict(src), brand)
    for name, u, g, kcal, recipe, aka, extra in rows(os.path.join(SRC, 'menu_kenangan.txt')):
        n = total(vals, recipe)[1]
        add('DRINK', name, split_units(u, g, extra), float(g), [x * float(kcal) / n[0] for x in n], aka + ' coffee kopken',
            {'type': 'est', 'url': 'https://bbtea.sg/menus/kenangan-coffee/',
             'label': "Calories listed by BBTea.sg for the chain's Singapore shops. Protein, fat and carbs are our estimate. Indonesian cups are usually sweeter."}, 'Kopi Kenangan')
    recipes = [(None, '', r) for r in rows(os.path.join(SRC, 'menu_recipes.txt'))]
    recipes += [(None, ' seafood jakarta aneka bandar djakarta', r) for r in rows(os.path.join(SRC, 'menu_seafood.txt'))]
    recipes += [(r[0], ' shilin' if r[0] == 'Shihlin' else '', r[1:]) for r in rows(os.path.join(SRC, 'menu_brand_recipes.txt'))]
    for brand, more, (cui, name, u, recipe, aka, extra) in recipes:
        g, n, items = total(vals, recipe)
        shown = ', '.join(f"{gg:g} g {NAMES.get(k, k)}" for k, gg in items if k != 'water')
        label = f'Estimate added up from USDA ingredient values for a typical recipe: {shown}.'
        if brand:
            label = f'{brand} publishes no numbers. {label}'
        x = add(cui, name, split_units(u, g, extra), g, n, aka + more, {'type': 'est', 'label': label}, brand)
        if name in CORE:
            core_new[CORE[name]] = x
    return [f for f in out if not any(f is v for v in core_new.values())], core_new, vals


# ---------------- better values for core foods ----------------
def patch_core(core_new, vals):
    p = os.path.join(ROOT, 'data', 'foods.json')
    core = json.load(open(p, encoding='utf-8'))
    by = {f['id']: f for f in core}
    for cid, x in core_new.items():
        f = by[cid]
        f['aka'] = ' '.join(dict.fromkeys((f['aka'] + ' ' + x['aka']).replace(',', ' ').split()))
        f.update(per100=x['per100'], units=x['units'], src=x['src'], name=x['name'])
    # one-off corrections
    usda = {r[0]: r for r in json.load(open(os.path.join(ROOT, 'data', 'foods-usda.json'), encoding='utf-8'))['rows']}
    for cid, uid in {'kimchi': 'usda_75502520', 'soft_drink': 'usda_92410310', 'croissant': 'usda_51166000', 'samosa': 'usda_58124500', 'kungpao': 'usda_27445220'}.items():
        r = usda[uid]
        by[cid].update(per100=dict(zip(('kcal', 'p', 'f', 'c'), r[4:8])), src={'type': 'usda', 'code': r[9], 'label': f'USDA FNDDS 2021-2023, food code {r[9]}'})
    by['sashimi_salmon'].update(per100=dict(zip(('kcal', 'p', 'f', 'c'), vals['salmon'])), src={'type': 'usda', 'code': 'FDC 175167', 'label': 'USDA SR Legacy, FDC 175167 (Atlantic salmon, farmed, raw)'},
                                units=[{'u': 'potong', 'g': 15.0}, {'u': 'porsi (5 slices)', 'g': 75.0}])
    by['ramyeon'].update(per100=per100(120, 500, 10, 16, 79), src={'type': 'official', 'country': 'KR', 'label': 'Nongshim Shin Ramyun label, 120 g pack: 500 kcal. Other brands may differ.', 'url': 'https://www.costco.co.kr/p/524497'})
    g, n, _ = total(vals, 'porkshoulder 88,honey 12,lard 2')
    by['char_siu'].update(name='Char siu (chasiu, babi panggang merah)', aka='char siu charsiu chasio chasiu pork roast bbq pork babi', per100=per100(g, *n),
                          units=[{'u': 'porsi', 'g': 100}, {'u': 'slice', 'g': 12}],
                          src={'type': 'est', 'label': 'Estimate from USDA ingredient values: 88 g roast pork shoulder, 12 g honey, 2 g lard.'})
    by['bakpao']['aka'] = 'bakpau bapao char siu bao pork babi steamed bun'
    by['katsu_curry']['name'] = 'Chicken katsu curry rice'
    by['teriyaki_chicken'].update(per100={'kcal': 168, 'p': 13, 'f': 9.6, 'c': 7.5}, src={'type': 'tkpi', 'code': 'FP041', 'label': 'TKPI 2017 FP041 (Chicken teriyaki, masakan)'})
    for cid, u in {'emping': {'u': 'genggam', 'g': 20}, 'rempeyek': {'u': 'buah besar', 'g': 25}}.items():
        if u not in by[cid]['units']:
            by[cid]['units'].append(u)
    json.dump(core, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return core


# ---------------- duplicates ----------------
# Same dish listed twice. Left = hidden, right = kept (measured values win over estimates).
SAME = {
    'est_soto_bandung': 'soto_bandung', 'est_tempe_bacem': 'tempe_bacem', 'est_lemper_ayam': 'lemper', 'est_kue_lumpur': 'kue_lumpur',
    'est_emping': 'emping', 'est_rempeyek_kacang': 'rempeyek', 'est_kolak_pisang': 'kolak_pisang', 'est_spaghetti_aglio_olio': 'aglio_olio',
    'est_ramyeon_korean_instant_noodles': 'ramyeon', 'est_kimbap_1_roll': 'kimbap', 'est_chicken_katsu_curry_rice': 'katsu_curry',
    'est_croissant_bakery': 'croissant', 'est_jjajangmyeon': 'mn_jjajangmyeon', 'est_jjamppong': 'mn_jjamppong',
    'est_bika_ambon': 'tkpi_ap035', 'est_brongkos': 'tkpi_fp039', 'est_kue_sus_cream_puff': 'tkpi_ap075',
    'est_soto_kudus': 'tkpi_fp078', 'est_sop_saudara': 'tkpi_fp073', 'tkpi_fp041': 'teriyaki_chicken', 'tkpi_fp040': 'bulgogi',
    'est_pastel_goreng': 'pastel', 'est_kerupuk_putih': 'kerupuk_putih', 'est_lele_goreng': 'lele_goreng', 'est_risoles_ragout': 'risoles',
    'est_kepiting_saus_padang': 'mn_kepiting_saus_padang', 'est_kerang_hijau_saus_padang': 'mn_kerang_hijau_saus_padang',
    'est_udang_goreng_mentega': 'mn_udang_goreng_mentega', 'est_cumi_goreng_tepung': 'mn_cumi_goreng_tepung',
    'est_kopi_kenangan_es_kopi_kenangan_mantan_regular': 'mn_kopi_kenangan_kopi_kenangan_mantan_iced_regular',
    'est_kopi_kenangan_kopi_kenangan_black_aren_regular': 'mn_kopi_kenangan_kopi_susu_black_aren_iced_regular',
    'est_starbucks_butter_croissant_starbucks': 'mn_starbucks_buttery_croissant',
    'tkpi_kr003': 'mn_lard_minyak_babi',
    'usda_75502520': 'kimchi', 'usda_92410310': 'soft_drink', 'usda_51166000': 'croissant', 'usda_58124500': 'samosa', 'usda_27445220': 'kungpao',
    'usda_58150100': 'bibimbap', 'usda_58150520': 'tteokbokki',
    'usda_92400000': 'soft_drink', 'usda_41420200': 'mn_natto', 'usda_81202000': 'mn_lard_minyak_babi',
    'usda_25220350': 'mn_bratwurst',
    'usda_58151100': 'usda_58151180', 'usda_22601040': 'mn_bacon_pan_fried', 'usda_22601000': 'mn_bacon_pan_fried',
    'usda_22709010': 'mn_pork_rinds_kerupuk_kulit_babi_rambak_babi', 'usda_22002000': 'mn_minced_pork_cooked_babi_cincang',
}
TKPI_UNITS = {'tkpi_ap035': [['potong', 60.0]], 'tkpi_fp039': [['mangkuk', 250.0]], 'tkpi_ap075': [['buah', 40.0]],
              'tkpi_fp078': [['mangkuk', 300.0]], 'tkpi_fp073': [['mangkuk', 350.0]],
              'tkpi_fp053': [['porsi', 100.0]]}


def usda_same(rows_):
    """USDA survey codes that are one food entered under several codes ('NS as to fat' / 'fat added'): the numbers are
    identical and the names match once the survey wording is removed. The clearest name is kept."""
    def key(name):
        n = name.lower()
        n = re.sub(r'\bns as to [^,]*', ' ', n)
        n = re.sub(r'\b(nfs|fat added|fresh|from dried)\b', ' ', n)
        return ' '.join(re.findall(r'[a-z0-9%/]+', n))
    groups = collections.defaultdict(list)
    for r in rows_:
        groups[(key(r[1]), r[3], tuple(r[4:8]))].append(r)
    out = {}
    for g in groups.values():
        if len(g) > 1:
            g.sort(key=lambda r: ('fat added' not in r[1], len(re.findall(r'NS as to|NFS', r[1])), len(r[1])))
            out.update({r[0]: g[0][0] for r in g[1:]})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sr')
    foods, core_new, vals = build(ap.parse_args().sr)
    write('foods-menus.json', foods)
    core = patch_core(core_new, vals)
    data = lambda n: json.load(open(os.path.join(ROOT, 'data', n), encoding='utf-8'))
    tk = data('foods-tkpi.json')
    for r in tk['rows']:
        r[8] = TKPI_UNITS.get(r[0], r[8])
    fix_tkpi(tk['rows'])
    write('foods-tkpi.json', tk)
    us = data('foods-usda.json')['rows']
    known = {f['id'] for f in core + foods + data('foods-chains.json')} | {r[0] for r in tk['rows'] + us}
    retired = {**usda_same(us), **SAME}
    for a, b in list(retired.items()):
        while b in retired:
            b = retired[b]
        retired[a] = b
        assert a in known and b in known, (a, b)
    write('retired.json', retired)
    for f in foods:  # catch typing mistakes: calories must match the macros
        m = f['per100']; e = 4 * m['p'] + 9 * m['f'] + 4 * m['c']
        if m['kcal'] > 25 and abs(e - m['kcal']) / m['kcal'] > .15 and f['cui'] != 'DRINK':
            print('  check', f['name'], round(m['kcal']), 'vs macros', round(e), f['src']['type'])


if __name__ == '__main__':
    main()
