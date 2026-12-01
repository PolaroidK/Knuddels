"""Radio-Symbol aus derselben Bildquelle und demselben Ausschnitt wie im Wunschbereich erzeugen.

Nur zur Ressourcenpflege: Python mit Pillow 12.3.0. Reguläre Builds verwenden die versionierte ICO-Datei.
"""
from pathlib import Path
from PIL import Image

project = Path(__file__).resolve().parents[1]
source = Image.open(project / "src/assets/mischwerk-radio.png").convert("RGBA")
# styles.css blendet die unteren 26 Prozent mit dem zusätzlichen Schriftzug aus.
emblem = source.crop((0, 0, source.width, round(source.height * 0.74)))
emblem = emblem.crop(emblem.getchannel("A").point(lambda alpha: 255 if alpha > 8 else 0).getbbox())
side = max(emblem.size)
canvas = Image.new("RGBA", (side, side))
canvas.alpha_composite(emblem, ((side - emblem.width) // 2, (side - emblem.height) // 2))
canvas.save(project / "assets/radio.ico", sizes=[(size, size) for size in (16, 24, 32, 48, 64, 128, 256)])
print("Radio-Symbol als mehrstufiges Windows-Icon erzeugt.")
