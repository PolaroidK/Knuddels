from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

import os
# Ziel relativ zu diesem Skript: project/hall-of-games/project/docs/
output = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'hall-of-games-bug-empfaenger-anleitung.pdf')
ink = HexColor('#182033')
purple = HexColor('#8752a5')
soft = HexColor('#f4f0f7')
green = HexColor('#0a7c57')
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='TitleHog', parent=styles['Title'], fontName='Helvetica-Bold', fontSize=23, leading=28, textColor=ink, spaceAfter=8))
styles.add(ParagraphStyle(name='LeadHog', parent=styles['BodyText'], fontSize=11, leading=16, textColor=HexColor('#4d5060'), spaceAfter=14))
styles.add(ParagraphStyle(name='HeadingHog', parent=styles['Heading2'], fontName='Helvetica-Bold', fontSize=14, leading=18, textColor=purple, spaceBefore=12, spaceAfter=7))
styles.add(ParagraphStyle(name='BodyHog', parent=styles['BodyText'], fontSize=10, leading=14, textColor=ink, spaceAfter=7))
styles.add(ParagraphStyle(name='SmallHog', parent=styles['BodyText'], fontSize=8.5, leading=12, textColor=HexColor('#4d5060')))

doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=19*mm, rightMargin=19*mm, topMargin=17*mm, bottomMargin=16*mm)
story = []
story += [Paragraph('Hall of Games - Bug-Empfänger', styles['TitleHog']), Paragraph('Kurzanleitung für den sicheren Empfang von Bugmeldungen auf diesem PC.', styles['LeadHog'])]
box = Table([[Paragraph('<b>Zielordner</b><br/>C:\\Users\\alexk\\Desktop\\Hall of Games Bug-Meldungen', styles['BodyHog']), Paragraph('<b>Ablage neuer Meldungen</b><br/>Bugmeldungen', styles['BodyHog'])]], colWidths=[85*mm, 85*mm])
box.setStyle(TableStyle([('BACKGROUND', (0,0), (-1,-1), soft), ('BOX', (0,0), (-1,-1), .6, purple), ('VALIGN', (0,0), (-1,-1), 'TOP'), ('LEFTPADDING', (0,0), (-1,-1), 10), ('RIGHTPADDING', (0,0), (-1,-1), 10), ('TOPPADDING', (0,0), (-1,-1), 9), ('BOTTOMPADDING', (0,0), (-1,-1), 9)]))
story += [box, Spacer(1, 8)]
story += [Paragraph('So funktioniert der Empfang', styles['HeadingHog'])]
steps = [
    '<b>Empfänger läuft automatisch:</b> Der PC-Abruf startet nach jeder Windows-Anmeldung im Hintergrund.',
    '<b>Verbindung bleibt eingerichtet:</b> Die Cloud-Adresse und der App-Schlüssel sind bereits fest in Hall of Games hinterlegt. Du musst nichts kopieren oder eintragen.',
    '<b>Neue Meldungen ansehen:</b> Öffne den Ordner <b>Bugmeldungen</b>. Jede Meldung liegt dort als einzelne JSON-Datei; ein angehängtes Bild ist darin enthalten.',
    '<b>Alte Meldungen:</b> Eine Meldung verschwindet aus der HOG-Verwaltung, sobald sie vom Cloud-Postfach angenommen wurde. Ist der PC aus, holt er sie nach dem nächsten Start ab.'
]
for number, step in enumerate(steps, 1):
    row = Table([[Paragraph(str(number), ParagraphStyle('Number', parent=styles['BodyHog'], textColor=HexColor('#ffffff'), alignment=1, fontName='Helvetica-Bold')), Paragraph(step, styles['BodyHog'])]], colWidths=[10*mm, 160*mm])
    row.setStyle(TableStyle([('BACKGROUND', (0,0), (0,0), purple), ('VALIGN', (0,0), (-1,-1), 'TOP'), ('BOX', (0,0), (-1,-1), .35, HexColor('#d8c9e2')), ('LEFTPADDING', (0,0), (0,0), 3), ('RIGHTPADDING', (0,0), (0,0), 3), ('TOPPADDING', (0,0), (-1,-1), 6), ('BOTTOMPADDING', (0,0), (-1,-1), 6), ('LEFTPADDING', (1,0), (1,0), 8)]))
    story += [row, Spacer(1, 5)]
story += [Paragraph('Beim PC-Neustart', styles['HeadingHog']), Paragraph('Du musst nichts neu eintragen: Das Cloud-Bugpostfach hat eine feste HTTPS-Adresse. Nach der Windows-Anmeldung startet der lokale Abruf automatisch und holt neue Meldungen ab. War der PC aus, bleiben Meldungen sicher im Cloud-Postfach und werden nach dem nächsten Start abgeholt.', styles['BodyHog'])]
story += [Paragraph('Ordnerübersicht', styles['HeadingHog'])]
folders = [
    ['Verbindung', 'Lokale Empfänger-Konfiguration - nicht weitergeben'],
    ['Bugmeldungen', 'Neue Bugmeldungen als einzelne JSON-Dateien, optional mit Bildanhang'],
    ['Protokolle', 'Technische Start- und Fehlerprotokolle']
]
table = Table([[Paragraph('<b>Ordner</b>', styles['BodyHog']), Paragraph('<b>Inhalt</b>', styles['BodyHog'])]] + [[Paragraph(a, styles['SmallHog']), Paragraph(b, styles['SmallHog'])] for a,b in folders], colWidths=[51*mm, 119*mm])
table.setStyle(TableStyle([('BACKGROUND', (0,0), (-1,0), soft), ('GRID', (0,0), (-1,-1), .3, HexColor('#d8c9e2')), ('VALIGN', (0,0), (-1,-1), 'TOP'), ('LEFTPADDING', (0,0), (-1,-1), 7), ('RIGHTPADDING', (0,0), (-1,-1), 7), ('TOPPADDING', (0,0), (-1,-1), 5), ('BOTTOMPADDING', (0,0), (-1,-1), 5)]))
story += [table, Spacer(1, 10)]
notice = Table([[Paragraph('<b>Wichtig:</b> Erst wenn der PC den Empfang mit Erfolg bestätigt, verschwindet die Meldung aus der App. Ist der PC oder die Verbindung nicht erreichbar, bleibt sie in der Warteschlange und wird später erneut versucht.', ParagraphStyle('Notice', parent=styles['BodyHog'], textColor=green))]], colWidths=[170*mm])
notice.setStyle(TableStyle([('BACKGROUND', (0,0), (-1,-1), HexColor('#edf8f3')), ('BOX', (0,0), (-1,-1), .6, green), ('LEFTPADDING', (0,0), (-1,-1), 10), ('RIGHTPADDING', (0,0), (-1,-1), 10), ('TOPPADDING', (0,0), (-1,-1), 8), ('BOTTOMPADDING', (0,0), (-1,-1), 8)]))
story += [notice, Spacer(1, 8), Paragraph('Stand: 14.10.2026', styles['SmallHog'])]
doc.build(story)
