"""La interfaz del juego, para la web y la wiki: sus colores, letras, medidas y texturas en CSS.

Uso, desde la raíz de la web (Python 3 con Pillow, fonttools y brotli):

    pip install pillow fonttools brotli
    npm run game-ui                 # rehace los archivos de la web y de la wiki
    npm run eval:game-ui            # no escribe: sale con 1 si el juego cambió desde la última vez

--game  checkout del juego. Por defecto, la carpeta vetus-rex al lado de esta.
--wiki  checkout de la wiki. Por defecto, vetus-rex-wiki al lado de esta; si no está, solo la web.

Lee del juego (y nada se copia a mano):
  assets/ui/Theme.tres            márgenes, tamaños de letra, colores y qué textura lleva cada pieza
  scripts/ui/UiPalette.gd         la paleta
  scripts/ui/ItemUIUtils.gd       los colores de rareza
  scripts/ui/FramedStyleBox.gd    cuánto mide la sombra de las ventanas
  assets/ui/**                    las texturas y las fuentes que nombra el Theme

Escribe en cada sitio:
  game-ui.css                     las variables --g-* (web: src/styles/, wiki: styles/)
  public/game-ui/                 el cuero, el fondo, las piezas grandes y las fuentes
  public/game-ui/fuentes.json     la huella de cada archivo del juego que se usó

Y para los emails, solo en la web:
  supabase/functions/_shared/game_ui.ts   los colores y las líneas del marco
  public/game-ui/email-*                  las piezas en PNG y JPG: los correos no entienden border-image

Es lo mismo que hace tools/release/launcher_ui.py del juego con el launcher: la interfaz se cambia
en el juego y acá se vuelve a correr. game-ui.css no se edita a mano.
"""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.normpath(os.path.join(HERE, '..'))
SIBLINGS = os.path.normpath(os.path.join(WEB, '..'))

PALETTE = 'scripts/ui/UiPalette.gd'
RARITY = 'scripts/ui/ItemUIUtils.gd'
FRAMED = 'scripts/ui/FramedStyleBox.gd'
THEME = 'assets/ui/Theme.tres'

# Las letras de los tres idiomas de los sitios (y las de los nombres con acentos de Europa).
FONT_RANGES = ((0x20, 0x7E), (0xA0, 0x17F), (0x218, 0x21B), (0x2010, 0x2027), (0x2030, 0x203A),
               (0x20AC, 0x20AC), (0x2122, 0x2122), (0x2190, 0x2193), (0x2212, 0x2212), (0x1E9E, 0x1E9E))
FONTS = (
    ('Alegreya SC', 700, 'assets/ui/fonts/AlegreyaSC-Bold.ttf'),
    ('Fira Sans', 400, 'assets/ui/fonts/FiraSans-Regular.ttf'),
    ('Fira Sans', 700, 'assets/ui/fonts/FiraSans-Bold.ttf'),
)
FONT_LICENSES = ('assets/ui/fonts/AlegreyaSC-OFL.txt', 'assets/ui/fonts/FiraSans-OFL.txt')
DROPDOWN = 'scripts/ui/DropdownStyle.gd'
CURSORS = (('--g-cursor', 'assets/ui/cursor.png', 'auto'), ('--g-pointer', 'assets/ui/pointer.png', 'pointer'))
DROPDOWN_ARROW = 'assets/ui/icons/icon-arrow-left.png'
BACKDROP = 'assets/ui/loading/background.jpg'
BACKDROP_WIDTH = 1280
EMAIL = 'email-'  # las piezas de los emails: la wiki no las lleva
EMAIL_TS = os.path.join(WEB, 'supabase', 'functions', '_shared', 'game_ui.ts')
EMAIL_COLORS = ('text', 'text-soft', 'muted', 'gold', 'gold-bright', 'panel', 'danger', 'info', 'quest')
EMAIL_PLAQUE = 26  # el alto de .tag en src/index.css


# ---------------------------------------------------------------- el Theme

def parse_value(raw):
    """Un valor de un .tres: número, Color, ExtResource/SubResource o texto."""
    raw = raw.strip()
    m = re.match(r'^Color\((.*)\)$', raw)
    if m:
        return tuple(float(v) for v in m.group(1).split(','))
    m = re.match(r'^(ExtResource|SubResource)\("([^"]+)"\)$', raw)
    if m:
        return (m.group(1), m.group(2))
    if re.match(r'^-?\d+(\.\d+)?$', raw):
        return float(raw)
    if raw.startswith('"') and raw.endswith('"'):
        return raw[1:-1].replace('\\"', '"').replace('\\\\', '\\')
    return raw


def parse_theme(text):
    """{'ext': {id: ruta}, 'sub': {id: {clave: valor}}, 'theme': {'Tipo/grupo/nombre': valor}}."""
    ext, sub, theme = {}, {}, {}
    current = None
    for line in text.splitlines():
        if line.startswith('[ext_resource'):
            path = re.search(r'\bpath="res://([^"]+)"', line).group(1)
            ext[re.search(r'\bid="([^"]+)"', line).group(1)] = path
        elif line.startswith('[sub_resource'):
            current = sub.setdefault(re.search(r'\bid="([^"]+)"', line).group(1), {})
        elif line.startswith('[resource]'):
            current = theme
        elif current is not None and ' = ' in line:
            key, raw = line.split(' = ', 1)
            current[key] = parse_value(raw)
    return {'ext': ext, 'sub': sub, 'theme': theme}


def parse_palette(text):
    return {name: '#' + value.lower() for name, value in
            re.findall(r'^const ([A-Z_]+) := Color\("([0-9a-fA-F]{6})"\)', text, re.M)}


def parse_rarity(text, palette):
    """Los colores de get_rarity_color, en #rrggbb."""
    body = text[text.index('static func get_rarity_color'):]
    out = {}
    for name, expr in re.findall(r'ItemData\.Rarity\.([A-Z]+): return ([^#\n]+)', body)[:5]:
        expr = expr.strip()
        if expr.startswith('UiPalette.'):
            out[name.lower()] = palette[expr.split('.')[1]]
        elif '"' in expr:
            out[name.lower()] = '#' + expr.split('"')[1].lower()
        else:
            out[name.lower()] = css_color(tuple(float(v) for v in expr[6:-1].split(',')))
    return out


# ---------------------------------------------------------------- CSS

def num(v):
    return ('%.3f' % v).rstrip('0').rstrip('.')


def css_color(c):
    r, g, b = (round(max(0.0, min(1.0, v)) * 255) for v in c[:3])
    a = c[3] if len(c) > 3 else 1.0
    return '#%02x%02x%02x' % (r, g, b) if a >= 0.9995 else 'rgba(%d, %d, %d, %s)' % (r, g, b, num(a))


def data_uri(mime, data):
    return 'url("data:%s;base64,%s")' % (mime, base64.b64encode(data).decode('ascii'))


class Game:
    """El checkout del juego: lee cada archivo una vez y anota su huella."""

    def __init__(self, root):
        self.root = root
        self.hashes = {}

    def read(self, path):
        with open(os.path.join(self.root, path), 'rb') as f:
            data = f.read()
        # los de texto, con los finales de línea de git (en Windows salen con CRLF)
        stable = data.replace(b'\r\n', b'\n') if path.endswith(('.tres', '.gd', '.svg', '.txt')) else data
        self.hashes[path] = hashlib.sha256(stable).hexdigest()[:16]
        return stable

    def text(self, path):
        return self.read(path).decode('utf-8')


class Build:
    def __init__(self, game):
        self.game = game
        self.files = {}  # public/game-ui/<nombre> -> bytes
        t = parse_theme(game.text(THEME))
        self.ext, self.sub, self.theme = t['ext'], t['sub'], t['theme']
        self.palette = parse_palette(game.text(PALETTE))
        self.rarity = parse_rarity(game.text(RARITY), self.palette)
        framed = game.text(FRAMED)
        self.shade_margin = int(float(re.search(r'const SHADE_MARGIN := ([\d.]+)', framed).group(1)))
        self.shade_full = float(re.search(r'const SHADE_FULL_HEIGHT := ([\d.]+)', framed).group(1))
        self.shade_min = float(re.search(r'clampf\(size\.y / SHADE_FULL_HEIGHT, ([\d.]+)', framed).group(1))
        self.bg_inset = int(re.search(r'var bg_inset := (\d+)', framed).group(1))
        self.corner = int(re.search(r'var corner_top_left := (\d+)', framed).group(1))

    # --- lecturas del Theme

    def style(self, slot):
        """El StyleBox de "Tipo/styles/estado"."""
        return self.sub[self.theme[slot][1]]

    def path(self, ref):
        return self.ext[ref[1]]

    # --- imágenes

    def image(self, path):
        from PIL import Image
        return Image.open(io.BytesIO(self.game.read(path)))

    @staticmethod
    def webp(img, **opts):
        out = io.BytesIO()
        img.save(out, 'WEBP', method=6, **(opts or {'lossless': True, 'quality': 100}))
        return out.getvalue()

    def inline(self, path):
        """Una textura adentro del CSS: las chicas, para que un botón no parpadee al pasar el mouse."""
        if path.endswith('.svg'):
            svg = re.sub(rb'\s*<!--.*?-->', b'', self.game.read(path), flags=re.S)
            return data_uri('image/svg+xml', svg)
        return data_uri('image/webp', self.webp(self.image(path).convert('RGBA')))

    def file(self, name, data):
        self.files[name] = data
        return 'url("/game-ui/%s")' % name

    # --- las piezas

    def frame(self, sb, width=None):
        """border-image de un FramedStyleBox: el corte y lo que sale por fuera de la caja."""
        corner = int(sb.get('corner_top_left', self.corner))
        for c in ('top_right', 'bottom_right', 'bottom_left'):
            if int(sb.get('corner_' + c, self.corner)) != corner:
                raise SystemExit('game_ui: esquinas distintas en un marco; border-image necesita las cuatro iguales')
        outset = int(sb.get('frame_outset', 0))
        tail = ' / %dpx' % outset if outset else ''
        return '%s %d / %dpx%s stretch' % (self.inline(self.path(sb['frame'])), corner, corner, tail)

    def window(self):
        """La ventana: el cuero repetido y, encima, las ocho piezas de la sombra con la brasa."""
        sb = self.style('PanelContainer/styles/panel')
        leather = self.image(self.path(sb['face'])).convert('RGB')
        face = self.file('leather.webp', self.webp(leather, quality=96))
        shade = self.image(self.path(sb['shade'])).convert('RGBA')
        w, h = shade.size
        m = self.shade_margin
        cut = {
            'tl': (0, 0, m, m), 'tr': (w - m, 0, w, m), 'bl': (0, h - m, m, h), 'br': (w - m, h - m, w, h),
            't': (m, 0, w - m, m), 'b': (m, h - m, w - m, h), 'l': (0, m, m, h - m), 'r': (w - m, m, w, h - m),
        }
        pieces = {k: data_uri('image/webp', self.webp(shade.crop(box))) for k, box in cut.items()}
        fallback = css_color(sb['bg_color'][:3])

        def layers(x, y, whole=False):
            """Con "whole" las piezas caen en píxeles enteros: si el alto tiene decimales se ve la unión."""
            full = 'round(down, 100%, 1px)' if whole else '100%'
            y = 'round(down, %s, 1px)' % y if whole else y
            side = 'round(down, 50%, 1px)' if whole else '50%'
            across, down = 'calc(%s - 2 * %s)' % (full, x), 'calc(%s - 2 * %s)' % (full, y)
            spots = (('tl', '0 0', x, y), ('tr', '%s 0' % full, x, y), ('bl', '0 %s' % full, x, y),
                     ('br', '%s %s' % (full, full), x, y), ('t', '%s 0' % side, across, y),
                     ('b', '%s %s' % (side, full), across, y), ('l', '0 %s' % side, x, down),
                     ('r', '%s %s' % (full, side), x, down))
            rows = ['var(--g-shade-%s) %s / %s %s no-repeat padding-box' % (k, at, sx, sy) for k, at, sx, sy in spots]
            rows.append('%s left top / %dpx %dpx repeat padding-box %s' % (face, leather.width, leather.height, fallback))
            return ',\n    '.join(rows)

        # FramedStyleBox.shade_margin: a tamaño real desde SHADE_FULL_HEIGHT; más baja, se achica.
        low = 'clamp(%spx, %s%%, %dpx)' % (num(m * self.shade_min), num(100.0 * m / self.shade_full), m)
        low_x = '%dpx' % round(m * 160 / self.shade_full)  # el ancho no puede depender del alto: el de 160 px
        out = [('--g-shade-%s' % k, v) for k, v in pieces.items()]
        windows = (('--g-window-bg', '%dpx' % m), ('--g-window-low-bg', low_x))
        self.whole = [(name, layers(x, low, whole=True)) for name, x in windows]
        out += [(name, layers(x, low)) for name, x in windows]
        out += [
            ('--g-leather', '%s left top / %dpx %dpx repeat %s' % (face, leather.width, leather.height, fallback)),
            ('--g-window-border', '%dpx solid transparent' % self.bg_inset),
            ('--g-window-frame', self.frame(sb)),
        ]
        return out

    def capsule(self, slot):
        """border-image de una cápsula: las puntas con su alto y el centro repetido las veces que entre."""
        sb = self.style(slot)
        cap = sb.get('cap', 18.0)
        return '%s 0 %s fill round stretch' % (self.inline(self.path(sb['texture'])), num(cap))

    def capsule_middle(self, slot):
        """El centro de una cápsula, como fondo: un <select> dibuja la flecha encima, y con "fill" la taparía."""
        sb = self.style(slot)
        img, cap = self.image(self.path(sb['texture'])).convert('RGBA'), int(sb.get('cap', 18.0))
        middle = img.crop((cap, 0, img.width - cap, img.height))
        return '%s left top / %dpx 100%% round no-repeat padding-box' % (data_uri('image/webp', self.webp(middle)), middle.width)

    def dropdown(self):
        """Listas desplegables: las medidas y el hover salen de DropdownStyle.gd; la flecha apunta abajo."""
        code = self.game.text(DROPDOWN)
        number = lambda name: float(re.search(r'^const %s := ([\d.]+)' % name, code, re.M).group(1))
        hover = [float(v) for v in re.search(r'^const ROW_HOVER := Color\(([^)]+)\)', code, re.M).group(1).split(',')]
        arrow = self.image(DROPDOWN_ARROW).convert('RGBA').rotate(90)
        return [
            ('--g-select-height', '%dpx' % number('HEIGHT')),
            ('--g-select-size', '%dpx' % number('FONT_SIZE')),
            ('--g-select-arrow', data_uri('image/webp', self.webp(arrow))),
            ('--g-select-arrow-size', '%dpx' % number('ARROW_SIZE')),
        ] + [
            ('--g-select-%s' % state, self.capsule_middle('Button/styles/%s' % state)) for state in ('normal', 'hover', 'pressed')
        ] + [
            ('--g-list-padding', '%dpx' % number('LIST_PADDING')),
            ('--g-row-hover', css_color(hover)),
            ('--g-separator', css_color(self.style('PopupMenu/styles/separator')['bg_color'])),
        ]

    def css(self):
        t = self.theme
        window_title, button = 'WindowTitle', 'Button'
        inset = self.style('InsetPanel/styles/panel')
        thin = self.style('TooltipPanel/styles/panel')
        chat = self.style('ChatPanel/styles/panel')
        focus = self.style('Button/styles/focus')
        field = self.style('LineEdit/styles/normal')
        track = self.style('VScrollBar/styles/scroll')
        color = lambda slot: css_color(t[slot])
        px = lambda v: num(v) + 'px'

        groups = []
        groups.append(('Paleta (UiPalette.gd)', [('--g-' + k.lower().replace('_', '-'), v) for k, v in self.palette.items()]))
        groups.append(('Rarezas (ItemUIUtils.gd)', [('--g-rarity-' + k, v) for k, v in self.rarity.items()]))
        groups.append(('Letras', [
            ('--g-font-title', "'Alegreya SC', Georgia, serif"),
            ('--g-font', "'Fira Sans', 'Segoe UI', system-ui, sans-serif"),
            ('--g-title-size', px(t[window_title + '/font_sizes/font_size'])),
            ('--g-title-color', color(window_title + '/colors/font_color')),
            ('--g-title-shadow', '%s %s 0 %s' % (px(t[window_title + '/constants/shadow_offset_x']),
                                                 px(t[window_title + '/constants/shadow_offset_y']),
                                                 color(window_title + '/colors/font_shadow_color'))),
            ('--g-plaque-size', px(t['ZonePlaque/font_sizes/font_size'])),
            ('--g-section-size', px(t['SectionHeader/font_sizes/font_size'])),
            ('--g-text-size', px(t['Label/font_sizes/font_size'])),
            ('--g-field-size', px(t['LineEdit/font_sizes/font_size'])),
        ]))
        groups.append(('Ventana (PanelContainer): cuero, brasa y marco de oro', self.window()))
        groups.append(('Interior hundido (InsetPanel) y campos (LineEdit)', [
            ('--g-inset-bg', '%s padding-box' % css_color(inset['bg_color'])),
            ('--g-inset-border', '%dpx solid transparent' % int(inset['bg_inset'])),
            ('--g-inset-radius', '%dpx' % int(inset['bg_corner_radius'])),
            ('--g-inset-frame', self.frame(inset)),
            ('--g-field-padding', '%dpx %dpx' % (int(field['content_margin_top']) - 1, int(field['content_margin_left']) - 1)),
            ('--g-field-focus', '1px solid ' + css_color(self.style('LineEdit/styles/focus')['border_color'])),
            ('--g-placeholder', color('LineEdit/colors/font_placeholder_color')),
            ('--g-selection', color('LineEdit/colors/selection_color')),
        ]))
        groups.append(('Ficha (TooltipPanel) y caja del chat (ChatPanel): una línea fina', [
            ('--g-thin-bg', css_color(thin['bg_color'])),
            ('--g-thin-solid', css_color(thin['bg_color'][:3])),
            ('--g-thin-border', '1px solid transparent'),
            ('--g-thin-radius', '%dpx' % int(thin['bg_corner_radius'])),
            ('--g-thin-frame', self.frame(thin)),
            ('--g-chat-bg', css_color(chat['bg_color'])),
            ('--g-chat-radius', '%dpx' % int(chat['bg_corner_radius'])),
            ('--g-chat-frame', self.frame(chat)),
        ]))
        groups.append(('Marcos de rareza de los íconos', [
            ('--g-rarity-frame-' + r, '%s 12 / 12px / 4px stretch' % self.inline('assets/ui/panels/rarity_%s.png' % r))
            for r in self.rarity
        ]))
        buttons = [
            ('--g-btn-height', px(self.image(self.path(self.style('Button/styles/normal')['texture'])).height)),
            ('--g-btn-padding', px(self.style('Button/styles/normal')['content_margin_left'])),
            ('--g-btn-size', px(t[button + '/font_sizes/font_size'])),
            ('--g-btn-color', color('Button/colors/font_color')),
            ('--g-btn-color-hover', color('Button/colors/font_hover_color')),
            ('--g-btn-color-pressed', color('Button/colors/font_pressed_color')),
            ('--g-btn-color-disabled', color('Button/colors/font_disabled_color')),
            ('--g-btn-disabled', num(self.style('Button/styles/disabled')['modulate_color'][3])),
            ('--g-btn-focus', '%dpx solid %s' % (int(focus['border_width_left']), css_color(focus['border_color']))),
            ('--g-btn-focus-offset', px(focus['expand_margin_left'] - focus['border_width_left'])),
        ]
        for face, kind in (('dark', 'Button'), ('ember', 'SuccessButton'), ('blood', 'dangerButton')):
            for state in ('normal', 'hover', 'pressed'):
                buttons.append(('--g-btn-%s-%s' % (face, state), self.capsule('%s/styles/%s' % (kind, state))))
        for state in ('normal', 'hover', 'pressed'):
            buttons.append(('--g-round-' + state, '%s center / 100%% 100%% no-repeat' % self.inline('assets/ui/buttons/button_round_%s.png' % state)))
            buttons.append(('--g-round-small-' + state, '%s center / 100%% 100%% no-repeat' % self.inline('assets/ui/buttons/button_round_small_%s.png' % state)))
        groups.append(('Botones: cápsulas de piedra, brasa y sangre; redondos', buttons))
        medallion = self.path(self.style('PortraitMedallion/styles/panel')['texture'])
        groups.append(('Retratos, placa de zona, regla de hierro y pestañas', [
            ('--g-medallion', '%s center / 100%% 100%% no-repeat' % self.file('medallion.webp', self.webp(self.image(medallion).convert('RGBA')))),
            ('--g-plaque', self.capsule('ZonePlaque/styles/normal')),
            ('--g-rule', '%s 0 10 fill / 0 10px stretch' % data_uri('image/svg+xml', self.sub[self.style('IronRule/styles/panel')['texture'][1]]['_source'].encode('utf-8'))),
            ('--g-tab-frame', '%s %d / %dpx stretch' % (self.inline('assets/ui/panels/panel_tab.png'), self.corner, self.corner)),
            ('--g-tab-open', self.inline('assets/ui/panels/tab_open.png')),
            ('--g-tab-closed', self.inline('assets/ui/panels/tab_closed.png')),
            ('--g-tab-closed-hover', self.inline('assets/ui/panels/tab_closed_hover.png')),
        ]))
        groups.append(('Casillas, interruptores, barras, listas y barra de desplazamiento', [
            ('--g-check-on', data_uri('image/svg+xml', self.sub[t['CheckBox/icons/checked'][1]]['_source'].encode('utf-8'))),
            ('--g-check-off', data_uri('image/svg+xml', self.sub[t['CheckBox/icons/unchecked'][1]]['_source'].encode('utf-8'))),
            ('--g-toggle-on', self.inline('assets/ui/controls/toggle_on.svg')),
            ('--g-toggle-off', self.inline('assets/ui/controls/toggle_off.svg')),
            ('--g-bar', '%s 5 fill / 5px stretch' % self.inline('assets/ui/bars/bar_trough.svg')),
            ('--g-bar-craft', '%s 5 fill / 5px stretch' % self.inline('assets/ui/bars/bar_fill_craft.svg')),
            ('--g-bar-hp', '%s 5 fill / 5px stretch' % self.inline('assets/ui/bars/bar_fill_hp.svg')),
            ('--g-bar-mana', '%s 5 fill / 5px stretch' % self.inline('assets/ui/bars/bar_fill_mana.svg')),
            ('--g-bar-xp', '%s 5 fill / 5px stretch' % self.inline('assets/ui/bars/bar_fill_xp.svg')),
            ('--g-mark', self.inline('assets/ui/controls/menu_mark.svg')),
            ('--g-scroll-track', css_color(track['bg_color'])),
            ('--g-scroll-line', css_color(track['border_color'])),
            ('--g-scroll-grabber', css_color(self.style('VScrollBar/styles/grabber')['bg_color'])),
            ('--g-scroll-hover', css_color(self.style('VScrollBar/styles/grabber_highlight')['bg_color'])),
            ('--g-scroll-pressed', css_color(self.style('VScrollBar/styles/grabber_pressed')['bg_color'])),
        ]))
        groups.append(('Listas desplegables (DropdownStyle.gd) y separadores', self.dropdown()))
        groups.append(('Cursores (CursorManager.gd): la flecha y la mano de los botones', [
            (name, '%s 0 0, %s' % (self.inline(path), fallback)) for name, path, fallback in CURSORS]))
        groups.append(('Fondo de la pantalla de carga', [('--g-backdrop', self.backdrop())]))

        out = [
            '/* La interfaz del juego (vetus-rex, assets/ui/Theme.tres). Lo escribe scripts/game_ui.py de la web:',
            '   no editar a mano. Para cambiar algo, cambiarlo en el juego y correr "npm run game-ui". */',
            '',
        ]
        for family, weight, path in FONTS:
            name = os.path.splitext(os.path.basename(path))[0] + '.woff2'
            out += ['@font-face {', "  font-family: '%s';" % family,
                    '  src: %s format("woff2");' % self.file(name, self.font(path)),
                    '  font-weight: %d;' % weight, '  font-style: normal;', '  font-display: swap;', '}', '']
        for path in FONT_LICENSES:
            self.files[os.path.basename(path)] = self.game.read(path)
        out.append(':root {')
        for i, (title, tokens) in enumerate(groups):
            if i:
                out.append('')
            out.append('  /* %s */' % title)
            out += ['  %s: %s;' % (k, v) for k, v in tokens]
        out += ['}', '', '/* Las mismas ventanas en píxeles enteros, donde el navegador sabe redondear */',
                '@supports (width: round(down, 1.5px, 1px)) {', '  :root {']
        out += ['    %s: %s;' % (k, v.replace('\n', '\n  ')) for k, v in self.whole]
        out += ['  }', '}', '']
        return '\n'.join(out)

    # --- los emails

    def email(self, css, page):
        """Las mismas piezas, cortadas para armarlas con tablas. Devuelve game_ui.ts."""
        from PIL import Image
        token = lambda name: re.search(r'--g-%s: ([^;]+);' % name, css).group(1)
        hexa = lambda c: '#%02x%02x%02x' % tuple(int(round(v)) for v in c[:3])
        over = lambda top, back: [t * top[3] / 255.0 + b * (1 - top[3] / 255.0) for t, b in zip(top[:3], back)]

        def png(name, img):
            out = io.BytesIO()
            img.save(out, 'PNG', optimize=True)
            self.file('%s%s.png' % (EMAIL, name), out.getvalue())

        sb = self.style('PanelContainer/styles/panel')
        leather = self.image(self.path(sb['face'])).convert('RGB')
        out = io.BytesIO()
        leather.save(out, 'JPEG', quality=82, optimize=True)
        self.file(EMAIL + 'leather.jpg', out.getvalue())
        mean = leather.resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))

        # La sombra de la ventana: cuatro tiras que se repiten
        shade, m = self.image(self.path(sb['shade'])).convert('RGBA'), self.shade_margin
        w, h = shade.size
        for name, box in (('top', (m, 0, w - m, m)), ('bottom', (m, h - m, w - m, h)),
                          ('left', (0, m, m, h - m)), ('right', (w - m, m, w, h - m))):
            png('shade-' + name, shade.crop(box))

        # El marco: las esquinas en imagen y los lados en líneas de 1 px, que se estiran solas
        frame, c = self.image(self.path(sb['frame'])).convert('RGBA'), self.corner
        w, h = frame.size
        back = tuple(int(page[i:i + 2], 16) for i in (1, 3, 5))
        for name, box, start in (('tl', (0, 0, c, c), (0, 0)), ('tr', (w - c, 0, w, c), (c - 1, 0)),
                                 ('bl', (0, h - c, c, h), (0, c - 1)), ('br', (w - c, h - c, w, h), (c - 1, c - 1))):
            corner, todo = frame.crop(box), [start]
            while todo:  # el chaflán: lo que queda afuera del marco es la página, no el cuero
                x, y = todo.pop()
                if not (0 <= x < c and 0 <= y < c) or corner.getpixel((x, y))[3] == 255:
                    continue
                corner.putpixel((x, y), tuple(int(round(v)) for v in over(corner.getpixel((x, y)), back)) + (255,))
                todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
            png('corner-' + name, corner)
        depth = next(i for i in range(c) if frame.getpixel((w // 2, i))[3] == 0)
        lines = {}
        for side, turn, at in (('top', '90deg', lambda i, d: (i, d)), ('bottom', '90deg', lambda i, d: (i, h - 1 - d)),
                               ('left', '180deg', lambda i, d: (d, i)), ('right', '180deg', lambda i, d: (w - 1 - d, i))):
            lines[side] = []
            size = w if side in ('top', 'bottom') else h
            for d in range(depth):
                stops = [hexa(over(frame.getpixel(at(round(c + (size - 1 - 2 * c) * k / 8.0), d)), mean)) for k in range(9)]
                line = {'color': stops[4]}
                if len(set(stops)) > 1:
                    line['sheen'] = 'linear-gradient(%s, %s)' % (turn, ', '.join(stops))
                lines[side].append(line)

        # Las cápsulas: dos puntas y un centro que se repite
        def capsule(name, slot, height=None):
            sb = self.style(slot)
            img, cap = self.image(self.path(sb['texture'])).convert('RGBA'), int(sb.get('cap', 18.0))
            if height:
                cap, img = round(cap * height / img.height), img.resize((round(img.width * height / img.height), height), Image.Resampling.LANCZOS)
            for part, box in (('left', (0, cap)), ('middle', (cap, img.width - cap)), ('right', (img.width - cap, img.width))):
                png('%s-%s' % (name, part), img.crop((box[0], 0, box[1], img.height)))
            return {'height': img.height, 'cap': cap, 'color': hexa(img.getpixel((img.width // 2, img.height // 2)))}

        chat = self.style('ChatPanel/styles/panel')
        line = self.image(self.path(chat['frame'])).convert('RGBA')
        data = {
            'page': page,
            'color': {re.sub(r'-(\w)', lambda m: m.group(1).upper(), k): token(k) for k in EMAIL_COLORS},
            'font': token('font').replace('"', "'"),
            'fontTitle': token('font-title').replace('"', "'"),
            'titleShadow': token('title-shadow'),
            'inset': token('chat-bg'),
            'thinLine': hexa(line.getpixel((line.width // 2, int(chat.get('frame_outset', 0))))),
            'thinRadius': token('chat-radius'),
            'button': dict(capsule('button', 'SuccessButton/styles/normal'), text=token('btn-color'), size=token('btn-size')),
            'plaque': capsule('plaque', 'ZonePlaque/styles/normal', EMAIL_PLAQUE),
            'corner': c,
            'border': self.bg_inset,
            'shade': m,
            'frame': lines,
        }
        return ('// La interfaz del juego para los emails. Lo escribe scripts/game_ui.py: no editar a mano, correr\n'
                '// "npm run game-ui". Las imágenes están en public/game-ui/email-*.\n'
                'export const GAME = %s;\n' % json.dumps(data, indent=2, ensure_ascii=False))

    def backdrop(self):
        img = self.image(BACKDROP).convert('RGB')
        img = img.resize((BACKDROP_WIDTH, round(img.height * BACKDROP_WIDTH / img.width)))
        return self.file('backdrop.webp', self.webp(img, quality=82))

    def font(self, path):
        from fontTools import subset
        from fontTools.ttLib import TTFont
        font = TTFont(io.BytesIO(self.game.read(path)), recalcTimestamp=False)
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['kern', 'liga', 'locl', 'mark', 'mkmk', 'ccmp', 'tnum', 'lnum']
        opts.name_IDs = ['*']  # el copyright y la licencia van adentro de la fuente
        s = subset.Subsetter(opts)
        s.populate(unicodes=[c for a, b in FONT_RANGES for c in range(a, b + 1)])
        s.subset(font)
        font.flavor = 'woff2'
        out = io.BytesIO()
        font.save(out)
        return out.getvalue()


# ---------------------------------------------------------------- los sitios

def targets(wiki):
    out = [('web', os.path.join(WEB, 'src', 'styles', 'game-ui.css'), os.path.join(WEB, 'public', 'game-ui'))]
    if wiki and os.path.isdir(wiki):
        out.append(('wiki', os.path.join(wiki, 'styles', 'game-ui.css'), os.path.join(wiki, 'public', 'game-ui')))
    return out


def stale(game_root, public):
    """Los archivos del juego que cambiaron desde la última vez, según fuentes.json."""
    manifest = os.path.join(public, 'fuentes.json')
    if not os.path.exists(manifest):
        return ['(nunca se corrió)']
    with open(manifest, encoding='utf-8') as f:
        before = json.load(f)
    game, out = Game(game_root), []
    for path, digest in before.items():
        if not os.path.exists(os.path.join(game_root, path)):
            out.append(path + ' (ya no está)')
            continue
        game.read(path)
        if game.hashes[path] != digest:
            out.append(path)
    return out


def write(path, data):
    """De una sola vez: con el servidor de desarrollo abierto, Vite podría leer el archivo a medio escribir."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.tmp', 'wb') as f:
        f.write(data)
    os.replace(path + '.tmp', path)


def main():
    ap = argparse.ArgumentParser(description='La interfaz del juego, para la web y la wiki.')
    ap.add_argument('--game', default=os.path.join(SIBLINGS, 'vetus-rex'))
    ap.add_argument('--wiki', default=os.path.join(SIBLINGS, 'vetus-rex-wiki'))
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    if not os.path.exists(os.path.join(args.game, THEME)):
        raise SystemExit('game_ui: no encuentro el juego en %s (pasalo con --game)' % args.game)

    if args.check:
        bad = 0
        for name, _css, public in targets(args.wiki):
            changed = stale(args.game, public)
            bad += len(changed)
            print('%s: %s' % (name, 'al día' if not changed else 'cambió en el juego: ' + ', '.join(changed)))
        sys.exit(1 if bad else 0)

    build = Build(Game(args.game))
    css = build.css()
    with open(os.path.join(WEB, 'src', 'index.css'), encoding='utf-8') as f:
        page = re.search(r'--page: (#[0-9a-f]{6});', f.read()).group(1)
    write(EMAIL_TS, build.email(css, page).encode('utf-8'))
    css = css.encode('utf-8')
    manifest = json.dumps(dict(sorted(build.game.hashes.items())), indent=1).encode('utf-8') + b'\n'
    for name, css_path, public in targets(args.wiki):
        write(css_path, css)
        files = {k: v for k, v in build.files.items() if name == 'web' or not k.startswith(EMAIL)}
        for old in os.listdir(public) if os.path.isdir(public) else []:
            if old not in files and old != 'fuentes.json':
                os.remove(os.path.join(public, old))
        for file, data in files.items():
            write(os.path.join(public, file), data)
        write(os.path.join(public, 'fuentes.json'), manifest)
        print('%s: %s (%d KB) y %d archivos en %s (%d KB)' % (
            name, os.path.relpath(css_path, SIBLINGS), len(css) // 1024, len(files),
            os.path.relpath(public, SIBLINGS), sum(map(len, files.values())) // 1024))


if __name__ == '__main__':
    main()
