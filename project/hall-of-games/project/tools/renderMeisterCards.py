"""Rendert exakte Bewegungskarten aus dem einzigen fachlichen Kartenkatalog als PNG."""
import json
import math
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'project/src/client/games/knuddelmeister/assets'
SOURCE = 'project/src/backend/games/knuddelmeister/domain/MeisterCards.js'
script = "const fs=require('fs'),vm=require('vm'),c={HOG:{game:{}}};vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),c);process.stdout.write(JSON.stringify(c.HOG.game.MeisterCards.list()));"
CARDS = json.loads(subprocess.check_output(['node', '-e', script, SOURCE], cwd=ROOT))


def card_image(card):
    image = Image.new('RGBA', (640, 400))
    pixels = image.load()
    for y in range(400):
        for x in range(640):
            light = 6 * math.sin(x * .017) + 8 * (1 - y / 400)
            grain = ((x * 13 + y * 17) % 11) / 5
            pixels[x, y] = (int(17 + light + grain), int(30 + light + grain), int(43 + light + grain), 255)
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).rounded_rectangle((7, 7, 632, 392), 30, fill=255)
    image.putalpha(mask)
    draw = ImageDraw.Draw(image)
    for inset, colour in [(8, '#8d672f'), (11, '#f0d594'), (15, '#8a612c'), (19, '#c1a466')]:
        draw.rounded_rectangle((inset, inset, 639-inset, 399-inset), 27-inset//5, outline=colour, width=3)
    draw.rounded_rectangle((38, 35, 600, 364), 16, outline='#4d5351', width=2)
    # Das 5×5-Muster und alle Zielfelder werden aus denselben Regeldaten berechnet.
    start_x, start_y, pitch = 150, 43, 61
    for y in range(5):
        for x in range(5):
            box = (start_x+x*pitch, start_y+y*pitch, start_x+x*pitch+53, start_y+y*pitch+53)
            draw.rounded_rectangle(box, 7, fill='#182a37', outline='#53616a', width=2)
    for dx, dy in card['steps']:
        x, y = start_x+(2+dx)*pitch, start_y+(2+dy)*pitch
        draw.rounded_rectangle((x, y, x+53, y+53), 7, fill='#c89e53', outline='#f8e6b2', width=3)
        draw.line((x+7, y+7, x+45, y+7), fill='#fff2c8', width=2)
    x, y = start_x+2*pitch, start_y+2*pitch
    draw.rounded_rectangle((x, y, x+53, y+53), 7, fill='#e8e1cc', outline='#ffffff', width=3)
    draw.ellipse((x+17, y+17, x+36, y+36), fill='#253746')
    draw.polygon([(527, 135), (508, 166), (519, 166), (519, 200), (535, 200), (535, 166), (546, 166)], fill='#e5c68a')
    stamp = '#40d4cf' if card['start'] == 0 else '#f8a049'
    draw.ellipse((544, 315, 569, 340), fill=stamp, outline='#fae9bf', width=2)
    return image


def marker(name, colour, corners=False):
    image = Image.new('RGBA', (256, 256))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((14, 14, 241, 241), 27, outline=(0, 0, 0, 100), width=18)
    draw.rounded_rectangle((14, 14, 241, 241), 27, outline=colour, width=7 if corners else 4)
    if corners:
        for x in [22, 222]:
            for y in [22, 222]:
                draw.ellipse((x-5, y-5, x+5, y+5), fill='#fff0bb')
    if name == 'target-marker':
        # Einlegezeichen deutlich innerhalb der goldenen Brettkante halten.
        draw.rounded_rectangle((34, 34, 221, 221), 18,
                               fill=(249, 220, 150, 24), outline='#fff0bb', width=8)
        draw.polygon([(128, 92), (164, 128), (128, 164), (92, 128)],
                     fill='#f3d494', outline='#fff9dd', width=5)
        draw.polygon([(128, 111), (145, 128), (128, 145), (111, 128)],
                     fill='#6f542d')
    image.save(OUT / (name+'.png'))


if __name__ == '__main__':
    (OUT / 'cards').mkdir(parents=True, exist_ok=True)
    for card in CARDS:
        card_image(card).save(OUT / 'cards' / (card['id']+'.png'))
    marker('source-marker', '#b4b8ac')
    marker('target-marker', '#f9dc96', True)
    marker('selected-marker', '#ede5d7', True)
    print(f'{len(CARDS)} Bewegungskarten und drei dynamische Markierungen gerendert.')
