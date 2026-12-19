"""Datos del companion (/companion): los arma desde el juego y desde el exportador de la wiki.

Uso, desde la raíz de la web (necesita Python 3 con Pillow):

    python scripts/companion_data.py --game D:/Vetus-Rex --ref origin/staging --wiki D:/otra/carpeta

--game  checkout del juego (siropregno/Vetus-Rex). Se lee con `git show <ref>:...`, sin tocar lo
        que tenga abierto: el mapa, scenes/levels/world-00.tscn y locale/es.po. El mapa es
        tools/companion_map/companion_map.webp (+ .json con el rectángulo), el recorte horneado a
        8 px/m para el companion (tools/companion_map_bake.gd del juego); si en ese ref no está,
        el recorte de assets/ui/map/map.png (el del minimapa, ~2,7 px/m: borroso al acercar).
--wiki  la carpeta que escribe el exportador de la wiki del juego con --todos (todos los objetos
        de la base, no solo los que publica la wiki, porque una bolsa puede tener cualquiera):
          "$GODOT" --headless --path . -s tools/wiki_export.gd -- --out=D:/otra/carpeta --todos
        Lee datos/es.json, datos/en.json e iconos/.

Escribe public/companion-data/: mapa.webp (la parte jugable del oeste del mapa), iconos.png
(los íconos de los objetos en una sola hoja), es.json / en.json (objetos, criaturas, zonas, NPC,
misiones, recetas, controles, logros y eventos) y zonas.json (solo los nombres de las zonas, para la lista de
amigos de la web). El juego no tiene alemán: la web usa en.json para de.

Volver a correrlo cuando cambien los objetos, las criaturas o el mapa del juego.
"""
import argparse
import hashlib
import io
import json
import os
import re
import subprocess

from PIL import Image, ImageEnhance

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'companion-data')

# El mapa del companion, horneado aparte a más resolución (el .json trae el rectángulo y los px/m).
MAP_DETAIL = 'tools/companion_map/companion_map'
# Si no está: el mapa del minimapa (MinimapBaker.gd), 8192 px para el plano de agua de 3000 m
# centrado en 0, recortado acá.
MAP_PX = 8192
MAP_HALF = 1500.0
# La parte jugable del oeste (muelle, bosques, nido, ciudad), en metros del mundo.
X0, X1, Z0, Z1 = -680, -230, -320, 80
# mapa.webp: la mejor calidad que entre en este peso (el celular lo baja entero al abrir el mapa).
MAP_MAX_BYTES = 400_000
MAP_QUALITIES = (84, 80, 75, 70, 65, 60)
ICON = 56
COLS = 10

# Valores de venta (ItemDatabase.gd / CombatSystem.gd): las placas por armadura, las armas por
# nivel, el resto fijo.
FIXED_VALUE = {
    'spider_silk': 4, 'spider_fang': 8, 'craft_flower': 3, 'craft_pumpkin': 3,
    'regeneration_potion': 25, 'broken_paddle': 5, 'bronze_scrap': 2, 'iron_scrap': 4,
    'steel_scrap': 8, 'ingot_bronze': 10, 'ingot_iron': 20, 'ingot_steel': 40,
    'log_walnut': 2, 'log_oak': 4, 'log_quebracho': 8, 'matriarch_trophy': 0,
}
# Muertes para completar una entrada del Atlas (BestiaryDatabase.KILLS_TO_COMPLETE).
KILLS_TO_COMPLETE = {'minor': 10, 'normal': 25, 'elite': 10, 'boss': 3, 'unique': 10}

# Lo que se deduce de las líneas del tooltip en inglés (siempre iguales, sin importar el idioma).
SLOTS = {'Head': 'head', 'Chest': 'chest', 'Gloves': 'gloves', 'Legs': 'legs', 'Feet': 'feet',
         'Main Hand': 'main', 'Off Hand': 'off', 'Ring': 'ring', 'Necklace': 'neck', 'Back': 'back'}
TYPES = {'Weapon': 'weapon', 'Armor': 'armor', 'Consumable': 'consumable', 'Material': 'material',
         'Quest': 'quest'}
RARITY = {'Common': 0, 'Uncommon': 1, 'Rare': 2, 'Epic': 3, 'Legendary': 4}


def git_show(repo, ref, path):
    return subprocess.run(['git', '-C', repo, 'show', '%s:%s' % (ref, path)],
                          check=True, capture_output=True).stdout


def game_map(repo, ref):
    """La imagen del mapa (RGB) y su rectángulo en metros del mundo (x0, x1, z0, z1)."""
    Image.MAX_IMAGE_PIXELS = None
    try:
        meta = json.loads(git_show(repo, ref, MAP_DETAIL + '.json'))
        img = Image.open(io.BytesIO(git_show(repo, ref, MAP_DETAIL + '.webp'))).convert('RGB')
    except subprocess.CalledProcessError:
        meta = None
    if meta:
        # El .json de Godot trae -680.0: entero si lo es, como el recorte de abajo.
        rect = tuple(int(v) if float(v).is_integer() else v for v in (meta[k] for k in ('x0', 'x1', 'z0', 'z1')))
        want = (round((rect[1] - rect[0]) * meta['px_per_m']), round((rect[3] - rect[2]) * meta['px_per_m']))
        if img.size != want:
            raise SystemExit('%s.webp mide %s y el .json dice %s' % (MAP_DETAIL, img.size, want))
        return img, rect, '%s.webp (%g px/m)' % (MAP_DETAIL, meta['px_per_m'])
    full = Image.open(io.BytesIO(git_show(repo, ref, 'assets/ui/map/map.png')))
    s = MAP_PX / (2 * MAP_HALF)
    px = lambda v: round((v + MAP_HALF) * s)
    img = full.crop((px(X0), px(Z0), px(X1), px(Z1))).convert('RGB')
    return img, (X0, X1, Z0, Z1), 'assets/ui/map/map.png (%.2f px/m)' % s


def save_map(img, path):
    """Guarda el webp con la mejor calidad de MAP_QUALITIES que no pase MAP_MAX_BYTES."""
    for q in MAP_QUALITIES:
        buf = io.BytesIO()
        img.save(buf, 'WEBP', quality=q, method=6)
        if buf.tell() <= MAP_MAX_BYTES:
            break
    with open(path, 'wb') as f:
        f.write(buf.getvalue())
    return q, buf.tell()


def plate_value(armor):
    return max(5, round(armor * 3.5 / 5.0) * 5)


def weapon_value(level):
    total = int((80.0 + 20.0 * max(1, min(level, 60))) / 2.0)
    return plate_value(round(total * 0.4))


def po_dict(text):
    """msgid -> msgstr de un .po (solo entradas de una línea, alcanza para los nombres)."""
    out = {}
    for m in re.finditer(r'^msgid "(.*)"\nmsgstr "(.*)"$', text, re.M):
        if m.group(2):
            out[m.group(1)] = m.group(2)
    return out


def scene_places(tscn):
    """Zonas (ZoneArea), NPC y el portal de la mazmorra con su posición en el mundo."""
    zones, npcs, portal = [], {}, None
    blocks = re.split(r'\n(?=\[)', tscn)
    for b in blocks:
        head = b.split('\n', 1)[0]
        t = re.search(r'^transform = Transform3D\(([^)]*)\)', b, re.M)
        if not t:
            continue
        v = [float(x) for x in t.group(1).split(',')]
        x, z = round(v[9], 1), round(v[11], 1)
        zn = re.search(r'^zone_name = "(.*)"', b, re.M)
        if zn:
            zones.append({'key': zn.group(1), 'x': x, 'z': z,
                          'safe': bool(re.search(r'^safe_zone = true', b, re.M))})
            continue
        nm = re.match(r'\[node name="npc_([a-z]+)" parent="entities"', head)
        if nm:
            npcs[nm.group(1)] = (x, z)
        elif head.startswith('[node name="portal_dungeon_a"'):
            portal = (x, z)
    return zones, npcs, portal


def num_range(stats, key):
    lo, hi = stats[key], stats.get(key + '_max', stats[key])
    return [lo, hi]


def build(lang, d, en, places, po, ico_at, files, rect):
    zones_scene, npc_pos, portal = places

    def zone_name(key):
        return po.get(key, key) if lang == 'es' else key

    items = {}
    for iid, v in d['items'].items():
        ev = en['items'][iid]
        est = ev['stats']
        slot = next((SLOTS[s] for s in est if s in SLOTS), None)
        two = any(x == 'Two-Handed' or x.endswith(' Two-Handed') for x in est)  # 'Bow · Two-Handed'
        w = next((float(m.group(1)) for s in est for m in [re.match(r'Weight: ([\d.]+) kg', s)] if m), 0.0)
        armor = next((int(m.group(1)) for s in est for m in [re.match(r'Armor: (\d+)', s)] if m), None)
        t = TYPES.get(ev['type'], 'other')
        if iid in FIXED_VALUE:
            val = FIXED_VALUE[iid]
        elif t == 'armor' and armor is not None:
            val = plate_value(armor)
        elif t == 'weapon' and not iid.startswith('redemption') and iid != 'scythe':
            val = weapon_value(v['level'])
        else:
            val = None
        src = []
        for s in v['sources']:
            k = s['kind']
            e = {'k': k}
            if k in ('drop', 'equipment'):
                e.update(c=s['creature'], n=s['creature_name'], e=bool(s.get('elite')))
                if s.get('quest'):
                    e.update(q=s['quest'], qn=s.get('quest_name', ''))
            elif k == 'shop':
                e.update(npc=s['npc'], n=s['npc_name'], p=s['price'])
            elif k == 'craft':
                e.update(s=s['station'], n=s['station_name'])
            elif k == 'quest':
                e.update(q=s['quest'], n=s['quest_name'], ch=bool(s.get('choice')))
            elif k == 'gather':
                e.update(z=s['zone'], n=s['zone_name'])
            elif k == 'salvage':
                e.update(n=s['material'])
            if e not in src:
                src.append(e)
        # Sin el nivel ni el peso: la web los pone aparte (el botín guarda su propio nivel).
        st = [line for line, en_line in zip(v['stats'], est)
              if not en_line.startswith(('Level Required:', 'Weight:'))]
        items[iid] = {'n': v['name'], 't': t, 'o': v['type_order'], 'r': RARITY.get(ev['rarity'], 0),
                      'l': v['level'], 'lv': any(x.startswith('Level Required:') for x in est),
                      'st': st, 'd': v['description'], 'w': w, 'v': val,
                      'slot': slot, 'two': two, 'arm': armor, 'src': src}

    creatures = {}
    for cid, c in d['creatures'].items():
        s = c['stats']
        rank = en['creatures'][cid]['stats']['rank'].lower()
        el = c.get('elite')
        creatures[cid] = {
            'n': c['name'], 'sub': c.get('subtitle', ''), 'rank': rank,
            'need': KILLS_TO_COMPLETE.get(rank, 25),
            'lv': num_range(s, 'level'), 'hp': num_range(s, 'health'), 'dmg': num_range(s, 'damage'),
            'gold': [s['gold_min'], s['gold_max']], 'eq': s.get('equipment_chance', 0),
            'zones': [z['id'] for z in c['zones']], 'pw': [p['name'] for p in s.get('powers', [])],
            'drops': [{'i': x['item'], 'min': x['min'], 'max': x['max']} for x in s['drops']],
            'notes': c.get('notes', []),
            'elite': None if not el else {'lv': num_range(el, 'level'), 'hp': num_range(el, 'health'),
                                          'dmg': num_range(el, 'damage'), 'gold': [el['gold_min'], el['gold_max']]},
        }

    # Zonas: las del mapa (ZoneArea), con lo que la wiki sabe de cada una (criaturas, materiales).
    by_en = {z['name']: (zid, z) for zid, z in en['zones'].items()}
    zones = []
    for z in zones_scene:
        zid, ez = by_en.get(z['key'], (None, None))
        local = d['zones'][zid] if zid else None
        zones.append({'key': z['key'], 'id': zid, 'n': local['name'] if local else zone_name(z['key']),
                      'x': z['x'], 'z': z['z'], 'safe': z['safe'],
                      'c': [x['id'] for x in local['creatures']] if local else [],
                      'm': [x['id'] for x in local['materials']] if local else []})
    # Las de la wiki que no están en el mapa del mundo (la mazmorra).
    for zid, z in d['zones'].items():
        if not any(x['id'] == zid for x in zones):
            zones.append({'key': en['zones'][zid]['name'], 'id': zid, 'n': z['name'], 'x': None, 'z': None,
                          'safe': False, 'c': [x['id'] for x in z['creatures']], 'm': [x['id'] for x in z['materials']]})

    npcs = {}
    for nid, n in d['npcs'].items():
        x, z = npc_pos.get(nid, (None, None))
        npcs[nid] = {'n': n['name'], 'role': n['role'], 'x': x, 'z': z,
                     'shop': [{'i': s['id'], 'p': s['price']} for s in n.get('shop', [])],
                     'q': [q['id'] for q in n.get('quests', [])]}

    quests = {}
    for qid, q in d['quests'].items():
        quests[qid] = {'t': q['title'], 'npc': q['npc'], 'req': q['required_level'], 'o': q['order'],
                       'obj': [{'x': o['text'], 'c': o['count']} for o in q['objectives']],
                       'xp': q['xp'], 'gold': q['gold'], 'ch': [c['id'] for c in q.get('choices', [])],
                       'it': [{'i': i['id'], 'q': i.get('quantity', 1)} for i in q.get('items', [])],
                       'd': q['description']}

    recipes = {}
    for sid, st in d['recipes'].items():
        recipes[sid] = {'n': st['name'], 'r': [
            {'id': r['id'], 'out': r['result'], 'q': r['result_quantity'], 's': r['seconds'],
             'in': [{'i': i['id'], 'q': i['quantity']} for i in r['ingredients']]} for r in st['recipes']]}

    controls = [{'t': g['title'], 'a': [{'k': a['key'], 'n': a['name']} for a in g['actions']]}
                for g in d['controls']]

    # Logros (fase 4): los del juego, con lo que hace falta para medir el progreso desde lo guardado
    # (src/lib/companion.js, achievementProgress). Un export viejo, sin logros: la web no los muestra.
    ach = None
    if d.get('achievements'):
        a = d['achievements']
        entries = []
        for e in a['entries']:
            x = {'id': e['id'], 'g': e['group'], 'k': e['kind'], 'n': e['name'], 'x': e['text'],
                 'p': e['points'], 'ti': e['title'], 'max': e['max']}
            for key in ('of', 'c', 'm', 'metals'):
                if key in e:
                    x[key] = e[key]
            entries.append(x)
        ach = {'groups': [{'id': g['id'], 'n': g['name']} for g in a['groups']], 'list': entries,
               'tiers': [{'p': t['points'], 'gold': t['gold'], 'it': [{'i': i['id'], 'q': i['q']} for i in t['items']]}
                         for t in a['tiers']]}
    # Eventos del juego (fase 4; hoy Papá Noel): fechas de cada año y cada cuánto.
    events = [{'id': e['id'], 'n': e['name'], 'x': e['text'], 'from': e['from'], 'to': e['to'], 'every': e['every']}
              for e in d.get('events', [])]

    return {
        'v': 1, 'lang': lang,
        # «f»: un pedacito del hash del archivo, para la URL (?v=): con cada imagen nueva, el
        # navegador no mezcla la hoja vieja (en su caché) con las posiciones nuevas.
        'map': {'x0': rect[0], 'x1': rect[1], 'z0': rect[2], 'z1': rect[3], 'f': files['mapa.webp']},
        'ico': {'cols': COLS, 'rows': (len(ico_at) + COLS - 1) // COLS, 'at': ico_at, 'f': files['iconos.png']},
        'items': items, 'creatures': creatures, 'zones': zones, 'npcs': npcs, 'quests': quests,
        'recipes': recipes, 'controls': controls, 'ach': ach, 'events': events,
        'portal': None if not portal else {'x': portal[0], 'z': portal[1], 'n': zone_name('Cave Ruins')},
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n', 1)[0])
    ap.add_argument('--game', required=True)
    ap.add_argument('--ref', default='origin/staging')
    ap.add_argument('--wiki', required=True)
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)

    crop, rect, source = game_map(a.game, a.ref)
    # El mapa del juego es oscuro para ir debajo del HUD; en el celular se ve mejor más claro.
    crop = ImageEnhance.Contrast(ImageEnhance.Brightness(crop).enhance(1.45)).enhance(1.08)
    quality, size = save_map(crop, os.path.join(OUT, 'mapa.webp'))
    print('mapa: %s -> %dx%d px, calidad %d, %d KB' % (source, crop.width, crop.height, quality, size // 1024))

    datos = os.path.join(a.wiki, 'datos')
    langs = {l: json.load(open(os.path.join(datos, l + '.json'), encoding='utf-8')) for l in ('es', 'en')}
    # Un objeto sin ícono en el juego (hoy rat_tail) no entra a la hoja: la web le pone un «?».
    ids = sorted(i for i in langs['en']['items'] if os.path.isfile(os.path.join(a.wiki, 'iconos', i + '.png')))
    sheet = Image.new('RGBA', (COLS * ICON, ((len(ids) + COLS - 1) // COLS) * ICON), (0, 0, 0, 0))
    ico_at = {}
    for k, iid in enumerate(ids):
        ic = Image.open(os.path.join(a.wiki, 'iconos', iid + '.png')).convert('RGBA')
        if ic.size != (ICON, ICON):
            ic = ic.resize((ICON, ICON), Image.LANCZOS)
        sheet.paste(ic, ((k % COLS) * ICON, (k // COLS) * ICON), ic)
        ico_at[iid] = [k % COLS, k // COLS]
    sheet.save(os.path.join(OUT, 'iconos.png'), optimize=True)

    files = {f: hashlib.sha256(open(os.path.join(OUT, f), 'rb').read()).hexdigest()[:10]
             for f in ('mapa.webp', 'iconos.png')}
    places = scene_places(git_show(a.game, a.ref, 'scenes/levels/world-00.tscn').decode('utf-8'))
    po = po_dict(git_show(a.game, a.ref, 'locale/es.po').decode('utf-8'))
    zone_names = {}
    for lang, d in langs.items():
        data = build(lang, d, langs['en'], places, po, ico_at, files, rect)
        with open(os.path.join(OUT, lang + '.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
        zone_names[lang] = {z['key']: z['n'] for z in data['zones']}
    # Los nombres de las zonas solos, para la lista de amigos de la web (Components/Friends): el
    # juego manda la zona de cada amigo en inglés, como la llama ZoneArea.
    with open(os.path.join(OUT, 'zonas.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(zone_names, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        f.write('\n')
    print('ok:', len(ids), 'objetos,', crop.size, 'px de mapa ->', os.path.normpath(OUT))


if __name__ == '__main__':
    main()
