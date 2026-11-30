"""Reproduzierbare, maßhaltige Dominosteine und ein vollständiger Filztisch als PNG."""
import json
import math
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'project/src/client/games/domino/assets'
SCRIPT = "const fs=require('fs'),vm=require('vm'),c={window:{}};['project/src/backend/games/domino/domain/DominoTiles.js','project/src/client/games/domino/app/domino-geometry.js'].forEach(p=>vm.runInNewContext(fs.readFileSync(p,'utf8'),c));process.stdout.write(JSON.stringify({tiles:c.window.HogDominoTiles.list(),geometry:c.window.HogDominoGeometry}));"
DATA = json.loads(subprocess.check_output(['node', '-e', SCRIPT], cwd=ROOT))
PNG = DATA['geometry']['png']
SCALE = 2


def body():
    w, h = PNG['width']*SCALE, PNG['height']*SCALE
    image = Image.new('RGBA', (w, h))
    draw = ImageDraw.Draw(image)
    r = PNG['radius']*SCALE
    draw.rounded_rectangle((2*SCALE, 5*SCALE, w-2*SCALE-1, h-1), r, fill='#785b36')
    draw.rounded_rectangle((SCALE, 2*SCALE, w-SCALE-1, h-8*SCALE), r, fill='#d9b67f')
    material = Image.new('RGBA', image.size)
    pixels = material.load()
    for y in range(h):
        for x in range(w):
            u, v = x/w, y/h
            light = 12*math.exp(-((u-.2)**2+(v-.14)**2)/.23)-10*v
            grain = (((x*73856093) ^ (y*19349663)) % 17)/30
            pixels[x,y] = tuple(round(min(255, c+light+grain)) for c in (241,226,197))+(255,)
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).rounded_rectangle((6*SCALE, 3*SCALE, w-6*SCALE-1, h-14*SCALE), r-3*SCALE, fill=255)
    image.paste(material, (0,0), mask)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((8*SCALE, 5*SCALE, w-8*SCALE-1, h-16*SCALE), r-4*SCALE, outline='#fff5db', width=2*SCALE)
    draw.arc((8*SCALE, 5*SCALE, 62*SCALE, 59*SCALE), 182, 267, fill='#ffffed', width=3*SCALE)
    return image


def pip(draw, x, y):
    r = PNG['pipRadius']*SCALE
    draw.ellipse((x-r-2*SCALE,y-r-2*SCALE,x+r+2*SCALE,y+r+2*SCALE), fill='#b3a58e')
    draw.arc((x-r-2*SCALE,y-r-2*SCALE,x+r+2*SCALE,y+r+2*SCALE), 0, 178, fill='#fff3d6', width=2*SCALE)
    for inset in range(round(r)):
        t = inset/r
        colour = tuple(round(c*(1-t)+d*t) for c,d in zip((53,67,77),(15,28,42)))
        draw.ellipse((x-r+inset,y-r+inset,x+r-inset,y+r-inset), fill=colour)
    draw.ellipse((x-r*.44,y-r*.55,x-r*.12,y-r*.23), fill='#a4adad')


def stone(tile, base):
    image = base.copy()
    w, h = image.size
    draw = ImageDraw.Draw(image)
    draw.line((w*.14,h*.5+2*SCALE,w*.86,h*.5+2*SCALE), fill='#fff3d4', width=3*SCALE)
    draw.line((w*.14,h*.5,w*.86,h*.5), fill='#796a53', width=3*SCALE)
    draw.ellipse((w*.5-4*SCALE,h*.5-4*SCALE,w*.5+4*SCALE,h*.5+4*SCALE), fill='#b18b50', outline='#f1d49c', width=SCALE)
    for half,value in enumerate([tile['a'],tile['b']]):
        for x,y in DATA['geometry']['pips'][str(value)]:
            pip(draw, w*(.25+x*.25), half*h*.5+w*(.25+y*.25))
    return image


def backside(base):
    image = base.copy()
    draw = ImageDraw.Draw(image)
    w,h = image.size
    draw.rounded_rectangle((w*.09,h*.06,w*.91,h*.91), 16*SCALE, fill='#1b303f', outline='#c2a46c', width=3*SCALE)
    draw.rounded_rectangle((w*.12,h*.075,w*.88,h*.895), 12*SCALE, outline='#58616a', width=SCALE)
    for y in range(70*SCALE,round(h*.86),35*SCALE):
        for x in range(60*SCALE,round(w*.83),40*SCALE):
            draw.polygon([(x,y-8*SCALE),(x+8*SCALE,y),(x,y+8*SCALE),(x-8*SCALE,y)], outline='#52606a', width=SCALE)
    return image


def save_pair(image, name):
    image = image.resize((PNG['width'],PNG['height']),Image.Resampling.LANCZOS)
    image.save(OUT/'tiles'/(name+'.png'))
    image.transpose(Image.Transpose.ROTATE_90).save(OUT/'tiles'/(name+'-h.png'))


def table():
    w,h = 3072,2048
    image = Image.new('RGB',(w,h))
    pixels = image.load()
    for y in range(h):
        for x in range(w):
            grain = ((x*17+y*31) % 31)/7
            ribbon = math.sin(x*.035+math.sin(y*.007)*4)*4
            pixels[x,y] = (round(65+grain+ribbon),round(40+grain*.6+ribbon*.4),round(23+grain*.3))
    draw = ImageDraw.Draw(image)
    for inset,colour,width in [(5,'#281b13',12),(18,'#c09b53',7),(30,'#f1d29c',3),(40,'#6c4d2c',8),(51,'#a2804b',3)]:
        inset *= 2
        draw.rounded_rectangle((inset,inset,w-inset-1,h-inset-1),90,outline=colour,width=width*2)
    felt = Image.new('RGB',image.size)
    pixels = felt.load()
    for y in range(h):
        for x in range(w):
            grain = (((x*73856093) ^ (y*19349663))%23)/5
            light = 8*math.exp(-((x/w-.3)**2+(y/h-.3)**2)/.25)
            pixels[x,y] = (round(16+grain+light*.6),round(31+grain+light*.8),round(43+grain+light))
    mask = Image.new('L',image.size)
    ImageDraw.Draw(mask).rounded_rectangle((118,118,w-120,h-120),56,fill=255)
    image.paste(felt,(0,0),mask)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((118,118,w-120,h-120),56,outline='#17222d',width=16)
    image.save(OUT/'domino-table.png')


if __name__ == '__main__':
    (OUT/'tiles').mkdir(parents=True,exist_ok=True)
    base=body()
    for tile in DATA['tiles']:
        save_pair(stone(tile,base),'stone-'+str(tile['id']))
    save_pair(backside(base),'back')
    table()
    print('Domino: 28 maßhaltige Steinpaare, zwei Rückseiten und vollständiger Filztisch gerendert.')
