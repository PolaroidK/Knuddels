"""Rendert die maßhaltigen Knuddelnetz-Materialien aus dem einzigen Strecken- und Slotkatalog."""
import json
import math
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from netzTileRenderer import tile_image, paint_routes

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'project/src/client/games/knuddelnetz/assets'
script = "const fs=require('fs'),vm=require('vm'),c={HOG:{game:{}}};['NetzTiles','NetzGeometry'].forEach(n=>vm.runInNewContext(fs.readFileSync('project/src/backend/games/knuddelnetz/domain/'+n+'.js','utf8'),c));process.stdout.write(JSON.stringify({tiles:c.HOG.game.NetzTiles.list(),geometry:c.HOG.game.NetzGeometry}));"
DATA = json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))
FONT = Path('C:/Windows/Fonts/segoeui.ttf')


def font(size):
    return ImageFont.truetype(str(FONT), size)


def material(size, ivory=False):
    image = Image.new('RGBA', size)
    pixels = image.load()
    for y in range(size[1]):
        for x in range(size[0]):
            grain = ((x * 17 + y * 31) % 13) / 5
            light = 6 * math.sin(x * .021) + 8 * (1 - y / size[1])
            base = (226, 218, 196) if ivory else (17, 29, 38)
            pixels[x, y] = tuple(int(min(255, c + light + grain)) for c in base) + (255,)
    return image



def board():
    g = DATA['geometry']
    image = material((g['page'], g['page']))
    draw = ImageDraw.Draw(image)
    for inset, colour, width in [(3, '#654a29', 8), (12, '#dfc58e', 5), (21, '#8a6939', 5), (30, '#c5a671', 2)]:
        draw.rounded_rectangle((inset, inset, g['page']-inset-1, g['page']-inset-1), 24, outline=colour, width=width)
    o, p = g['origin'], g['pitch']
    for y in range(7):
        for x in range(7):
            centre = 2 <= x <= 4 and 2 <= y <= 4
            box = (o+x*p, o+y*p, o+(x+1)*p, o+(y+1)*p)
            draw.rectangle(box, fill='#233641' if centre else '#192d38', outline='#677079', width=2)
            draw.line((box[0]+5, box[1]+5, box[2]-5, box[1]+5), fill='#2b404c', width=2)
    draw.rectangle((o+2*p, o+2*p, o+5*p, o+5*p), outline='#c9a56a', width=5)
    for key, kind in g['exits'].items():
        cell, edge = [int(v) for v in key.split(':')]
        x, y = o+(cell % 7+.5)*p, o+(cell//7+.5)*p
        point = [(x, 25), (g['page']-25, y), (x, g['page']-25), (25, y)][edge]
        end = [(x, o), (o+7*p, y), (x, o+7*p), (o, y)][edge]
        paint_routes(image, [[point, end]], kind, p)
    image.save(OUT/'netz-board-v1.png')


def score_sheet():
    sheet = DATA['geometry']['scoreSheet']
    image = material((sheet['width'], sheet['height']), True)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((5, 5, 794, 434), 16, outline='#aa8751', width=5)
    labels = ['Verbundene Ausgänge', 'Längste Straße', 'Längste Schiene', 'Mittelfelder', 'Offene Enden', 'Gesamt']
    for row, label in enumerate(labels):
        y = sheet['rowTop']+row*sheet['rowHeight']
        if row == 5:
            draw.rounded_rectangle((18, y, 782, y+65), 8, fill='#d5c49b')
        draw.text((32, y+10), label, font=font(32), fill='#253842')
        if row < 5:
            draw.line((26, y+64, 774, y+64), fill='#b1a58a', width=1)
    image.save(OUT/'netz-score-sheet-v1.png')


def markers():
    for name, colour in [('target', '#e4ca8b'), ('selected', '#fff2c7'), ('invalid', '#dc8b79')]:
        image = Image.new('RGBA', (320, 320))
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((12, 12, 307, 307), 14, outline=colour, width=8)
        for x in [28, 292]:
            for y in [28, 292]:
                draw.ellipse((x-5, y-5, x+5, y+5), fill=colour)
        image.save(OUT/('marker-'+name+'.png'))
    image = Image.new('RGBA', (96, 96))
    draw = ImageDraw.Draw(image)
    draw.ellipse((8, 8, 87, 87), fill='#322b28', outline='#e9bbaa', width=5)
    draw.line((28, 28, 68, 68), fill='#f5ded4', width=8)
    draw.line((68, 28, 28, 68), fill='#f5ded4', width=8)
    image.save(OUT/'open-end.png')


if __name__ == '__main__':
    (OUT/'tiles').mkdir(parents=True, exist_ok=True)
    (OUT/'dice').mkdir(exist_ok=True)
    for entry in DATA['tiles']:
        tile_image(entry).save(OUT/'tiles'/f"route-{entry['id']}.png")
    for colour, ids in [('white', range(6)), ('red', [6, 6, 7, 7, 8, 8])]:
        for side, tile_id in enumerate(ids, 1):
            tile_image(DATA['tiles'][tile_id], 320, True).save(OUT/'dice'/f'route-{colour}-{side}.png')
    board()
    score_sheet()
    markers()
    print('Knuddelnetz: 15 Kacheln, zwölf Würfelflächen, Tableau, Wertungsblatt und vier Zustandsmarker gerendert.')
