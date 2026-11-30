# Knuddelleiter-Brett V5 – Bildbearbeitung

Am 28.10.2026 mit dem eingebauten image_gen-Werkzeug erzeugte, eigenständige Ableitung. Originale board-v4, ladder-v3 und snake-v4 bleiben unverändert. Finale Datei: project/src/client/games/knuddelleiter/assets/knuddelleiter-board-v5.png. Keine nachträgliche programmgesteuerte Bildbearbeitung.

Die erste Fassung wurde wegen verdeckter Nummern verworfen. Zwei gezielte Bildkorrekturen ergänzten alle fehlenden Nummern und verschlankten Leitern. Finale Sichtprüfung: 100 eindeutige Zahlen in korrekter Schlangenfolge, vier Leitern und vier Rutschwege mit unveränderten Endfeldern. Nummern 3, 25, 35, 62 und 71 liegen innerhalb ihrer Zelle versetzt, damit sie lesbar bleiben.

## Erstgenerierung

Use case: compositing.
Asset type: production PNG for a real snakes-and-ladders game, square 2048x2048.
Edit target Image 1: preserve the existing luxurious wooden/brass/green/ivory board, square geometry and EXACT 10x10 cells and their grid locations. Image 2: material reference for wooden brass-rung ladders. Image 3: material reference for green/gold snakes. Make ONE unified, carefully rendered, flat overhead board with all 100 numbers and EXACTLY the specified four ladders and four snakes baked into the board. No figures, dice, UI, arrows, panels, extra routes or labels. Frame complete, no crop.
Cell centers are x=11.98+8.48*column percent, y=88.25-8.48*rowFromBottom percent. A 10x10 serpentine path starts at lower left. Place a dark engraved readable number INSIDE each existing small upper-left brass medallion without moving the grid. Here are ALL rows from TOP to BOTTOM, each reading LEFT to RIGHT:
100 99 98 97 96 95 94 93 92 91
81 82 83 84 85 86 87 88 89 90
80 79 78 77 76 75 74 73 72 71
61 62 63 64 65 66 67 68 69 70
60 59 58 57 56 55 54 53 52 51
41 42 43 44 45 46 47 48 49 50
40 39 38 37 36 35 34 33 32 31
21 22 23 24 25 26 27 28 29 30
20 19 18 17 16 15 14 13 12 11
1 2 3 4 5 6 7 8 9 10
Exactly one number per cell, no duplicates or missing numbers.
LADDERS: 3 to 22 (bottom column3 to row3 column2), 18 to 46 (row2 column3 to row5 column6), 41 to 79 (row5 column1 to row8 column2), 71 to 92 (row8 column10 to top column9).
SNAKES: heads at 17,48,74,97 and tails respectively at 6,26,53,76. Heads must be unmistakably at the higher numbered end, tails at lower. Use slender elegant green-gold bodies curved slightly around the straight center-to-center lines; no extra branches. Wooden/brass ladder rails precisely connect cell centers, not number medallions. Keep routes slender (about 2.5% board width) and avoid obscuring ANY number medallion or cell border. In particular 18-to-46 passes near several number medallions, bend/offset the artistic rails a little to keep every digit unobstructed, without changing endpoint cells.
Keep all numbers high contrast, crisp and readable. Integrate materials and tiny contact shadows naturally. Bottom green border may have a small centered 'START' beneath cell1, no other text. This is an exact playable numbered board, not a decorative illustration. Preserve reference board's coordinates and original sophisticated materials; no camera perspective, no new cartoon style.

## Erste Korrektur

Use case: precise-object-edit. Edit this completed numbered board only to fix four covered/missing number medallions: 3 (bottom row, column3), 35 (row7 from top, column6), 62 (row4 from top, column2), 71 (row3 from top, column10). Restore exactly these four brass medallions with crisp dark readable numbers at the SAME upper-left location as the other 96. Keep all existing 96 numbers and their positions unchanged. Keep all four snakes and all route endpoint CELLS unchanged. Make all four wooden/brass ladders much slimmer, at most 3% of total board width across both rails, so that not a single number medallion is covered. Especially 41-to-79 ladder must avoid 62; 18-to-46 ladder must avoid 35; 3-to-22 must avoid the 3 badge; 71-to-92 must avoid 71. The rails can gently detour around a medallion but must remain recognisable functional rungs and connect the SAME source/destination cell centers. No additions, no labels, no new routes, no moving any cell. Preserve the exact frame, materials, grid, all snakes, all other text, all cell coordinates and flat overhead square composition. Output a final unified PNG with all 100 numbers visible and correct.

## Letzte Korrektur

Use case: precise-object-edit. Make ONLY TWO tiny corrections to this finished snakes-and-ladders board. Two number medallions are still missing: 71 and 25. Add small circular brass medallion with dark number "71" in the BOTTOM-LEFT of row3 from top, column10 (the cell at right edge containing the lower end of the top-right ladder). Suggested medallion center 85.8% from left, 31% from top, below/left of that ladder, fully within this cell. Add number "25" in a small brass medallion at the BOTTOM-RIGHT of row8 from top, column5. Suggested center 48.5% from left, 74% from top; this cell is between cells24 and26 and its normal top-left badge was covered by the long diagonal ladder. No digits may be covered by a route. Change NOTHING ELSE: all 98 other numbers including repaired 3,35,62 stay exactly as is; all existing snakes and ladders, their positions and endpoint cells, all wooden/brass/green board texture, square frame and exact10x10 cell geometry stay pixel-consistent. Do not move or delete other numbers; only add readable 71 and25 at the two safe indicated positions. No new routes, no UI, no figures.
