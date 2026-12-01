"""Native Launcher-Ableitungen aus der vorhandenen transparenten Logoquelle (Python 3, Pillow)."""
from collections import deque
from pathlib import Path
import hashlib, json, math
from PIL import Image, ImageChops, ImageDraw, ImageFilter, __version__

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "project/assets/logos/mischwerk-logo-freigestellt.png"
OUT = ROOT / "project/assets/icons"
WORK = ROOT / "../../build/android-radio/launcher-assets"

def main():
    original = SOURCE.read_bytes()
    source = Image.open(SOURCE).convert("RGBA")
    alpha = source.getchannel("A")
    # Die zusammenhängende Zahnradkontur ergibt die Grenze, nicht die schwarze Bildfläche.
    binary = bytearray(alpha.point(lambda a: 255 if a >= 128 else 0).tobytes())
    width, height = source.size
    largest = (0, None)
    for seed in range(len(binary)):
        if not binary[seed]: continue
        queue = [seed]; binary[seed] = 0
        count = 0; left = width; top = height; right = bottom = 0
        while queue:
            pos = queue.pop(); y, x = divmod(pos, width); count += 1
            left=min(left,x); right=max(right,x); top=min(top,y); bottom=max(bottom,y)
            for nxt in ([pos-1] if x else []) + ([pos+1] if x+1<width else []) + ([pos-width] if y else []) + ([pos+width] if y+1<height else []):
                if binary[nxt]: binary[nxt]=0; queue.append(nxt)
        if count > largest[0]: largest = (count, (left,top,right+1,bottom+1))
    bounds = largest[1]
    assert bounds and .85 < (bounds[2]-bounds[0])/(bounds[3]-bounds[1]) < 1.15 and bounds[3] < height*.8
    box = (max(0,bounds[0]-3), max(0,bounds[1]-3), min(width,bounds[2]+3), min(height,bounds[3]+3))
    motif = source.crop(box)
    # Nur Freistellreste weit außerhalb echter Konturen entfernen; die Quelle bleibt bytegleich.
    strong = motif.getchannel("A").point(lambda a: 255 if a>=128 else 0)
    vicinity = strong.filter(ImageFilter.MaxFilter(7))
    motif.putalpha(ImageChops.multiply(motif.getchannel("A"), vicinity))
    cx,cy=(motif.width-1)/2,(motif.height-1)/2
    samples=motif.getchannel("A")
    radius=max(math.hypot(x-cx,y-cy) for y in range(motif.height) for x in range(motif.width) if samples.getpixel((x,y))>0)
    # Die bestehende 15-%-XML-Einfassung wird bei Handy und Uhr berücksichtigt.
    target_radius = 201
    factor=target_radius/radius
    scaled=motif.resize((round(motif.width*factor),round(motif.height*factor)),Image.Resampling.LANCZOS)
    emblem=Image.new("RGBA",(432,432))
    emblem.alpha_composite(scaled,((432-scaled.width)//2,(432-scaled.height)//2))
    mono_alpha=ImageChops.multiply(emblem.getchannel("A"),ImageChops.lighter(ImageChops.lighter(emblem.getchannel("R"),emblem.getchannel("G")),emblem.getchannel("B")))
    mono=Image.new("RGBA",(432,432),(255,255,255,0));mono.putalpha(mono_alpha)
    OUT.mkdir(parents=True,exist_ok=True)
    emblem.save(OUT/"mischwerk-emblem.png");mono.save(OUT/"mischwerk-emblem-monochrome.png")
    # Eigenständiger Store-Export aus dem hochauflösenden Originalmotiv,
    # nicht aus dem kleinen Favicon oder einer vergrößerten Launcher-PNG.
    store_motif = motif.copy()
    store_motif.thumbnail((460, 460), Image.Resampling.LANCZOS)
    store_icon = Image.new("RGBA", (512, 512), (5, 5, 6, 255))
    store_icon.alpha_composite(store_motif, ((512-store_motif.width)//2, (512-store_motif.height)//2))
    store_icon.convert("RGB").save(OUT/"mischwerk-store.png")
    # Mindest-API 30/31: adaptive XML-Launcher benötigen keine alten Raster-Fallbacks.
    generated=[]
    WORK.mkdir(parents=True,exist_ok=True)
    # Normierte 108er-Vordergrundebene auf die zentrale 72er-Maskenfläche abbilden.
    foreground=emblem.resize((round(300*1.5*.7),)*2,Image.Resampling.LANCZOS)
    sheet=Image.new("RGBA",(1200,340),(20,20,20,255))
    for i,label in enumerate(["Kreis","Rundrechteck","Quadrat","Tropfen"]):
        mask=Image.new("L",(300,300));draw=ImageDraw.Draw(mask)
        if i==0:draw.ellipse((0,0,299,299),fill=255)
        elif i==1:draw.rounded_rectangle((0,0,299,299),radius=70,fill=255)
        elif i==2:draw.rectangle((0,0,299,299),fill=255)
        else:
            draw.ellipse((0,0,299,299),fill=255);draw.rectangle((150,150,299,299),fill=255)
        tile=Image.new("RGBA",(300,300),(5,5,6,255));tile.alpha_composite(foreground,((300-foreground.width)//2,(300-foreground.height)//2));tile.putalpha(mask)
        sheet.alpha_composite(tile,(i*300,0));ImageDraw.Draw(sheet).text((i*300+12,312),label,fill=(230,199,123))
    sheet.save(WORK/"launcher-mask-preview.png")
    assert SOURCE.read_bytes()==original
    report={"sourceSha256":hashlib.sha256(original).hexdigest(),"sourceSize":source.size,"detectedEmblemBounds":bounds,"cropWithAntialiasing":box,"foregroundRadiusFraction":target_radius*.7/(432/2),"safeLimit":.66,"sourceUnchanged":True,"pillow":__version__,"generatedRasterIcons":generated}
    assert report["foregroundRadiusFraction"] <= report["safeLimit"]
    (WORK/"validation.json").write_text(json.dumps(report,indent=2),encoding="utf8")
    print("Launcher aus transparentem Emblem abgeleitet; Quelle unverändert, Sicherheitszone eingehalten.")

if __name__ == "__main__": main()
