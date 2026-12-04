"""Plattenspieler-Emblem ohne kleinteiligen Schriftzug als Windows-Symbol erzeugen.

Nur für die Ressourcenpflege: Python und Pillow 12.3.0. Builds verwenden die versionierte ICO-Datei.
"""
from pathlib import Path
from PIL import Image

project = Path(__file__).resolve().parents[1]
assets = project / "src/MischWerk.Musikredaktion/Assets"
source = Image.open(assets / "MischWerk-Logo-Freigestellt.png").convert("RGBA")
emblem = source.crop((0, 0, source.width, round(source.height * 0.735)))
emblem = emblem.crop(emblem.getchannel("A").point(lambda alpha: 255 if alpha > 8 else 0).getbbox())
side = max(emblem.size)
canvas = Image.new("RGBA", (side, side))
canvas.alpha_composite(emblem, ((side - emblem.width) // 2, (side - emblem.height) // 2))
canvas.save(assets / "MischWerk-Freigestellt.ico", sizes=[(size, size) for size in (16, 24, 32, 48, 64, 128, 256)])
print("Plattenspieler-Emblem als mehrstufiges Windows-Symbol erzeugt.")
