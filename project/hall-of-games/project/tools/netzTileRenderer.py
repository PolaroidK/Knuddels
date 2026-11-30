"""Orthografische Keramikkacheln mit erhabenen Strecken; alle Maße relativ zum Slot."""
import math
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter

SUPERSAMPLE = 3


@lru_cache(maxsize=4)
def surface(size, asphalt=False):
    """Deterministische Materialprobe mit weichem Studiolicht statt sichtbarem Muster."""
    image = Image.new('RGBA', (size, size))
    pixels = image.load()
    for y in range(size):
        v = y / size
        for x in range(size):
            u = x / size
            grain = (((x * 73856093) ^ (y * 19349663)) % 101 / 100 - .5)
            if asphalt:
                light = 9 * (1-v) + 4 * math.exp(-((u-.25)**2+(v-.2)**2)/.15)
                base = (65, 72, 81)
                grain *= 3
            else:
                light = 15 * math.exp(-((u-.22)**2+(v-.15)**2)/.22) - 8*v
                light += 3 * math.exp(-((u-.8)**2+(v-.85)**2)/.08)
                base = (239, 224, 195)
                grain *= 1.2
            pixels[x, y] = tuple(round(max(0, min(255, c+light+grain))) for c in base)+(255,)
    return image


def ceramic(size):
    image = Image.new('RGBA', (size, size))
    s = size/320
    draw = ImageDraw.Draw(image)
    # Die schmale dunkle Seitenwand und die helle obere Fase geben echte Materialstärke.
    for inset in range(round(2*s), round(11*s)):
        t = (inset/s-2)/9
        shade = Image.new('RGBA', image.size)
        pen = ImageDraw.Draw(shade)
        for y in range(size):
            vertical = y/size
            base = (244+9*t-72*vertical*(1-t), 225+19*t-86*vertical*(1-t), 186+37*t-94*vertical*(1-t))
            pen.line((0, y, size, y), fill=tuple(round(c) for c in base)+(255,))
        mask = Image.new('L', image.size)
        ImageDraw.Draw(mask).rounded_rectangle((inset, inset, size-inset-1, size-inset-1), 23*s-inset*.45, fill=255)
        image.paste(shade, (0, 0), mask)
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).rounded_rectangle((10*s, 10*s, size-10*s-1, size-10*s-1), 17*s, fill=255)
    image.paste(surface(size), (0, 0), mask)
    glaze = Image.new('RGBA', image.size)
    pen = ImageDraw.Draw(glaze)
    pen.rounded_rectangle((12*s, 11*s, size-12*s-1, size-12*s-1), 15*s, outline=(255, 255, 242, 80), width=max(1, round(1.2*s)))
    pen.arc((10*s, 10*s, 52*s, 52*s), 185, 265, fill=(255, 255, 247, 200), width=round(2*s))
    image.alpha_composite(glaze)
    return image


def paths(sides, size):
    centre = (size/2, size/2)
    ports = [(size/2, 0), (size, size/2), (size/2, size), (0, size/2)]
    if len(sides) == 2:
        a, b = [ports[s] for s in sides]
        if (sides[0]-sides[1]) % 2:
            return [[((1-t)**2*a[0]+2*(1-t)*t*centre[0]+t*t*b[0],
                      (1-t)**2*a[1]+2*(1-t)*t*centre[1]+t*t*b[1]) for t in [i/96 for i in range(97)]]]
        return [[a, centre, b]]
    return [[ports[side], centre] for side in sides]


def offset(points, distance):
    result = []
    for i, point in enumerate(points):
        before, after = points[max(0, i-1)], points[min(len(points)-1, i+1)]
        dx, dy = after[0]-before[0], after[1]-before[1]
        length = math.hypot(dx, dy) or 1
        result.append((point[0]-dy/length*distance, point[1]+dx/length*distance))
    return result


def samples(points, step, start=0):
    distance, target = 0, start
    for a, b in zip(points, points[1:]):
        dx, dy = b[0]-a[0], b[1]-a[1]
        length = math.hypot(dx, dy)
        if not length:
            continue
        while target <= distance+length:
            t = (target-distance)/length
            yield a[0]+dx*t, a[1]+dy*t, dx/length, dy/length, target
            target += step
        distance += length


def stroke(draw, points, colour, width):
    draw.line(points, fill=colour, width=max(1, round(width)), joint='curve')


def paint_routes(image, lines, kind, scale):
    s = scale/320
    if not lines:
        return
    shadow = Image.new('RGBA', image.size)
    pen = ImageDraw.Draw(shadow)
    if kind == 'H':
        for line in lines:
            stroke(pen, [(x, y+2*s) for x, y in line], (62, 40, 22, 105), 96*s)
        image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(1.7*s)))
        pen = ImageDraw.Draw(image)
        for line in lines:
            stroke(pen, line, '#c7b798', 92*s)
            stroke(pen, line, '#f0dfbd', 88*s)
        mask = Image.new('L', image.size)
        pen = ImageDraw.Draw(mask)
        for line in lines:
            stroke(pen, line, 255, 82*s)
        asphalt = surface(scale, True)
        # Auch die gedruckten Randausgänge verwenden dieselbe Streckenbreite.
        if asphalt.size != image.size:
            asphalt = asphalt.resize(image.size)
        image.paste(asphalt, (0, 0), mask)
        pen = ImageDraw.Draw(image)
        for line in lines:
            for x, y, dx, dy, at in samples(line, 1.5*s, 0):
                if int((at+10*s)/(22*s)) % 2 == 0:
                    if len(lines) > 2 and math.hypot(x-scale/2, y-scale/2) < 25*s:
                        continue
                    pen.ellipse((x-2.6*s, y-2.6*s, x+2.6*s, y+2.6*s), fill='#f5e6c8')
        return
    # Holzschwellen, ihre Kontaktschatten und darüber zwei getrennte Metallschienen.
    for line in lines:
        for x, y, dx, dy, _ in samples(line, 22*s, 8*s):
            nx, ny = -dy, dx
            corners = [(x+nx*a*s+dx*b*s, y+ny*a*s+dy*b*s+2*s) for a, b in [(-34,-5),(34,-5),(34,5),(-34,5)]]
            pen.polygon(corners, fill=(39, 27, 17, 105))
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(1.5*s)))
    pen = ImageDraw.Draw(image)
    for line in lines:
        for x, y, dx, dy, _ in samples(line, 22*s, 8*s):
            nx, ny = -dy, dx
            corners = [(x+nx*a*s+dx*b*s, y+ny*a*s+dy*b*s) for a, b in [(-34,-5),(34,-5),(34,5),(-34,5)]]
            pen.polygon(corners, fill='#725036', outline='#422f22', width=max(1, round(s)))
            stroke(pen, [(x-nx*32*s-dx*3*s, y-ny*32*s-dy*3*s),(x+nx*32*s-dx*3*s, y+ny*32*s-dy*3*s)], '#b28a5a', 1.5*s)
        for side in [-1, 1]:
            rail = offset(line, 16*s*side)
            stroke(pen, [(x, y+2.5*s) for x,y in rail], '#675542', 11*s)
            stroke(pen, rail, '#333937', 8*s)
            stroke(pen, rail, '#9d9b87', 5*s)
            stroke(pen, [(x-1.1*s, y-1.1*s) for x,y in rail], '#ede2c8', 1.8*s)


def bridge_base(image, size):
    s = size/320
    shadow = Image.new('RGBA', image.size)
    pen = ImageDraw.Draw(shadow)
    pen.rounded_rectangle((82*s, 103*s, 238*s, 226*s), 10*s, fill=(30, 24, 17, 150))
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(6*s)))
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle((86*s, 105*s, 234*s, 215*s), 6*s, fill='#bc9a61', outline='#f0d6a2', width=round(3*s))


def bridge_rails(image, size):
    s = size/320
    pixels = image.load()
    for x in range(round(88*s), round(232*s)):
        height_light = 11*math.sin((x/s-88)/144*math.pi)
        for y in range(round(120*s), round(200*s)):
            r, g, b, alpha = pixels[x, y]
            if r < 140:
                pixels[x, y] = tuple(round(c+height_light) for c in (r,g,b))+(alpha,)
    pen = ImageDraw.Draw(image)
    for y in [109, 211]:
        pen.rounded_rectangle((87*s, y*s, 233*s, (y+6)*s), 2*s, fill='#695037')
        pen.rounded_rectangle((87*s, (y-2)*s, 233*s, (y+2)*s), 2*s, fill='#e0c48b')
        stroke(pen, [(91*s, (y-2)*s),(229*s, (y-2)*s)], '#fff0c7', 1.3*s)
        for x in [92, 228]:
            pen.ellipse(((x-3)*s, (y-3)*s, (x+3)*s, (y+3)*s), fill='#efd7a2', outline='#82613a', width=max(1, round(s)))


def station(image, size):
    s = size/320
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle((105*s, 106*s, 215*s, 219*s), 10*s, fill='#8f7858')
    pen.rounded_rectangle((105*s, 102*s, 215*s, 211*s), 9*s, fill='#e2cda6', outline='#fcf0d0', width=round(2*s))
    pen.rounded_rectangle((116*s, 120*s, 204*s, 196*s), 5*s, fill='#81613c')
    pen.rectangle((121*s, 163*s, 199*s, 191*s), fill='#c8a465')
    for x in [127, 151, 175]:
        pen.rectangle((x*s, 170*s, (x+14)*s, 182*s), fill='#f8e3aa', outline='#705d42', width=round(s))
    # Gefaltetes, dunkelblaues Metalldach statt eines abstrakten Stationssymbols.
    pen.polygon([(113*s,166*s),(123*s,121*s),(197*s,121*s),(207*s,166*s)], fill='#273c49', outline='#101e28', width=round(2*s))
    pen.polygon([(123*s,121*s),(197*s,121*s),(204*s,149*s),(116*s,149*s)], fill='#4a5d66')
    stroke(pen, [(123*s,121*s),(197*s,121*s)], '#c9b78f', 2*s)
    for x in [137, 160, 183]:
        stroke(pen, [(x*s,124*s),(x*s,163*s)], '#718087', 1.2*s)


def tile_image(tile, size=320, die=False):
    render_size = size*SUPERSAMPLE
    image = ceramic(render_size)
    for kind in ['R', 'H']:
        sides = [i for i, edge in enumerate(tile['edges']) if edge == kind]
        if tile.get('station'):
            ports = [(render_size/2,0),(render_size,render_size/2),(render_size/2,render_size),(0,render_size/2)]
            lines = [[ports[side], (render_size/2,render_size/2)] for side in sides]
        else:
            lines = paths(sides, render_size)
        if tile.get('overpass') and kind == 'H':
            bridge_base(image, render_size)
        paint_routes(image, lines, kind, render_size)
    if tile.get('overpass'):
        bridge_rails(image, render_size)
    if tile.get('station'):
        station(image, render_size)
    if die:
        # Dieselbe Streckenzeichnung ist gut lesbar in die zentrale Würfelfläche eingelassen.
        background = Image.new('RGBA', image.size, '#eee4ce')
        small = image.resize((round(render_size*.82), round(render_size*.82)), Image.Resampling.LANCZOS)
        background.alpha_composite(small, (round(render_size*.09), round(render_size*.09)))
        image = background
    return image.resize((size, size), Image.Resampling.LANCZOS)
