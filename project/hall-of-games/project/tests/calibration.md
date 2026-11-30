# Tischkalibrierung: billiard-table-3d-v2.jpg

Bildgröße: **1199 × 675 px**. Die gemessene Filzkante (Polsternase) ist links oben
`(113,108)` und rechts unten `(1087,530)`. Daraus ergeben sich 974 px Nutzbreite
und 422 px Nutzhöhe.

Der feste Maßstab beträgt `2,540 / 974 = 0,002607803 m/px`. Damit ist die
Nutzfläche `2,540 m × 1,100493 m`; der gemeinsame Kugelradius ist
`0,028575 × 1,15 = 0,03286125 m`.

Die sechs Lochmitten und die getrennten Mündungssegmente stehen in
`backend/games/billiard/shared/pool-physics-core.js` in Bild-zu-Meter-Koordinaten. `?debug=1` zeichnet
die Kollisionssegmente cyan und die Lochradien grün über genau derselben
seitenverhältnisgetreuen Bildabbildung. Die Kontrolle erfolgt bei 1000×700 und
390 px Breite: Die Referenzpunkte der Filzkante liegen jeweils auf maximal einem
Bildpixel der gemessenen Kanten.
