# Gemeinsames französisches Blatt

`project/src/client/assets/cards/french/` enthält das gemeinsame Knuddel-
Kartendeck für künftig geplante Kartenspiele. Es wird nicht beim Start der Hall
of Games und nicht im Katalog geladen. Knuno besitzt weiterhin sein eigenes
UNO-Deck und verwendet diese Dateien nicht.

## Karten-IDs und Bestand

Die Dateinamen sind die stabilen IDs für Server und Client. `H`, `D`, `S` und
`C` stehen für Herz, Karo, Pik und Kreuz; Ränge sind `A`, `2` bis `10`, `J`,
`Q` und `K`. Die sichtbaren deutschen Bildkartenbezeichnungen sind Bube,
Dame und König; in der ID bleiben sie `J`, `Q`, `K`.

Die unveränderten Originalvorlagen umfassen 52 Blattkarten mit 1.200 × 1.680 px
und transparenten Ecken sowie `back.png` mit 1.060 × 1.484 px. Joker sind im
aktuellen Bestand nicht enthalten. Diese Originale bleiben erhalten.

Die aktive Familie verwendet zusätzlich 16 ausdrücklich benannte Ableitungen:
vier `*-10-corrected-v2.png` mit vollständigem Eckwert „10“ und zwölf
`*-{J,Q,K}-court-v2.png` mit Bube, Dame und König. Insgesamt liegen damit
69 PNGs in dieser Familie. Die Ableitungen wurden mit dem eingebauten
Imagegen-Werkzeug anhand der Originalkarten und etablierten Knuddel-Figuren
erstellt und einzeln auf Rang, Farbe, Rolle und vollständige Darstellung geprüft.
König: blauer Knuddel mit Krone, Mantel und Zepter. Dame: pinker Knuddel mit
Schleife, Tiara, Perlen und Umhang. Bube: grüner Knuddel mit Federkappe und
Pagenkragen. Sichtbar stehen K, D und B; die logischen IDs bleiben K, Q und J.

## Verwendung durch künftige Spiele

Ein Spiel lädt `app/hog-french-cards.js` vor seinem Kartenrenderer und verwendet
`HogFrenchCards.imagePath(card)` sowie `HogFrenchCards.label(card)`. Dieser
gemeinsame Vertrag ordnet die stabilen IDs den aktiven Originalen beziehungsweise
v2-Ableitungen zu. Neue Kartenspiele übernehmen denselben Vertrag; keine eigene
Versionsliste im Spiel. Knack und Mau-Mau verwenden ihn bereits.
Es werden nur die tatsächlich benötigten Bilder geladen, niemals das gesamte
Blatt auf Vorrat. Solitär benötigt das 52er-Blatt plus Rückseite. Ein künftiges Rommé benötigt zwei logische 52er-Blätter und zusätzlich noch
auszuarbeitende Joker; dafür darf kein vorhandenes Asset vorgetäuscht werden. Knack verwendet die 32 Karten der Ränge `7` bis `A` plus
Rückseite. Die Auswahl der IDs gehört jeweils zur Spielregel beziehungsweise
zum serverautoritativen Spielzustand.

Die Assets liegen bereits in der gemeinsamen Client-Quelle und werden vom
bestehenden Dist-Build und dessen Cache-Revision automatisch erfasst. Knack
referenziert nur die tatsächlich ausgeteilten Karten aus diesem 32er-Blatt;
fremde Hände bleiben bis zum Aufdecken ausschließlich serverseitig.

## Neuerzeugung

`project/tools/card-deck/` enthält `buildCardDeck.py` und `acc.py` als
nachvollziehbare Quellwerkzeuge. Für eine erneute Generierung ist Pillow
erforderlich. `CARD_DECK_TEMPLATE_DIR` kann auf den Ordner mit den Knuddel-
Vorlagen zeigen; ohne Variable wird der lokale Vorlagenordner auf dem Desktop
verwendet. Eine Neuerzeugung darf die freigegebenen Produktions-PNGs nur nach
visueller Prüfung und erneuter Assetprüfung ersetzen.
