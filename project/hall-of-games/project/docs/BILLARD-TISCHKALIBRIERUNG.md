# Tischkalibrierung: billiard-table-3d-v2.jpg

Maßgeblich ist `project/src/backend/shared/pool/physics/pool-geometry.js`; die Werte
hier geben diese Datei wieder. `project/tests/funktionen/billiard/billiard-physik.test.js` sichert
Filzkante und Lochlage ab.

Bildgröße: **1199 × 675 px**. Die Spielfläche beginnt links oben bei `(91,95)` und
endet rechts unten bei `(1107,552)`. Daraus ergeben sich 1016 px Nutzbreite und
457 px Nutzhöhe.

Der feste Maßstab beträgt `2,540 / 1016 = 0,0025 m/px`. Damit ist die Nutzfläche
`2,540 m × 1,1425 m`; der gemeinsame Kugelradius ist
`0,028575 × 1,15 = 0,03286125 m`.

Lochmitten in Bildkoordinaten und Fangradien: Ecktaschen `(83,560)`, `(1116,560)`,
`(83,87)`, `(1116,87)` mit 35 px; Mitteltaschen `(600,570)`, `(600,76)` mit 39 px.
Banden, Spitzen und Backen stehen in derselben Datei in Bildkoordinaten und werden
dort in Spielmeter umgerechnet.
