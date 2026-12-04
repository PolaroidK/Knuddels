"""Erzeugt die Bug-Empfänger-Anleitung als PDF aus ihrer Markdown-Quelle.

Quelle ist project/hall-of-games/docs/BUG-EMPFAENGER-ANLEITUNG.md, Ziel
build/hall-of-games/BUG-EMPFAENGER-ANLEITUNG.pdf im Repository-Stamm (Release-Asset).
Verstanden wird nur der Markdown-Umfang der Quelle: Überschriften, Absätze,
nummerierte Listen, Tabellen sowie **fett** und `Code` im Fließtext.
Aufruf: python tools/create_bug_receiver_guide.py [--output <pfad>]
Benötigt reportlab (pip install reportlab==4.5.1).
"""
import argparse
import html
import re
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

AREA = Path(__file__).resolve().parent.parent
SOURCE = AREA / 'docs' / 'BUG-EMPFAENGER-ANLEITUNG.md'
OUTPUT = AREA.parent.parent / 'build' / 'hall-of-games' / 'BUG-EMPFAENGER-ANLEITUNG.pdf'

INK, PURPLE, SOFT, GREEN, MUTED, LINE = (HexColor(value) for value in ('#182033', '#8752a5', '#f4f0f7', '#0a7c57', '#4d5060', '#d8c9e2'))
WIDTH = 170 * mm


def inline(text):
    """Fließtext nach reportlab-Markup: Sonderzeichen maskieren, dann **fett** und `Code`."""
    text = html.escape(text, quote=False)
    text = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', text)
    return re.sub(r'`(.+?)`', r'<font name="Courier">\1</font>', text)


def blocks(markdown):
    """Zerlegt die Quelle in (art, inhalt)-Blöcke: title, lead, heading, paragraph, steps, table."""
    result, lines = [], markdown.splitlines()
    index = 0
    while index < len(lines):
        line = lines[index].rstrip()
        if not line:
            index += 1
            continue
        if line.startswith('# '):
            result.append(('title', line[2:]))
        elif line.startswith('## '):
            result.append(('heading', line[3:]))
        elif line.startswith('|'):
            rows = []
            while index < len(lines) and lines[index].startswith('|'):
                cells = [cell.strip() for cell in lines[index].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-{3,}:?', cell) for cell in cells):
                    rows.append(cells)
                index += 1
            result.append(('table', rows))
            continue
        elif re.match(r'\d+\. ', line):
            steps = []
            while index < len(lines) and re.match(r'\d+\. ', lines[index]):
                steps.append(lines[index].split('. ', 1)[1].strip())
                index += 1
            result.append(('steps', steps))
            continue
        else:
            text = [line]
            while index + 1 < len(lines) and lines[index + 1].strip() and not re.match(r'(#|\||\d+\. )', lines[index + 1]):
                index += 1
                text.append(lines[index].strip())
            kind = 'lead' if result and result[-1][0] == 'title' else 'paragraph'
            result.append((kind, ' '.join(text)))
        index += 1
    return result


def styles():
    sheet = getSampleStyleSheet()
    body = ParagraphStyle('BodyHog', parent=sheet['BodyText'], fontSize=10, leading=14, textColor=INK, spaceAfter=7)
    return {
        'title': ParagraphStyle('TitleHog', parent=sheet['Title'], fontName='Helvetica-Bold', fontSize=23, leading=28, textColor=INK, spaceAfter=8),
        'lead': ParagraphStyle('LeadHog', parent=body, fontSize=11, leading=16, textColor=MUTED, spaceAfter=14),
        'heading': ParagraphStyle('HeadingHog', parent=sheet['Heading2'], fontName='Helvetica-Bold', fontSize=14, leading=18, textColor=PURPLE, spaceBefore=12, spaceAfter=7),
        'body': body,
        'small': ParagraphStyle('SmallHog', parent=body, fontSize=8.5, leading=12, textColor=MUTED, spaceAfter=0),
        'number': ParagraphStyle('NumberHog', parent=body, textColor=HexColor('#ffffff'), alignment=1, fontName='Helvetica-Bold', spaceAfter=0),
        'notice': ParagraphStyle('NoticeHog', parent=body, textColor=GREEN, spaceAfter=0),
    }


def padded(table, *extra):
    table.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 8), ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                               ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6), *extra]))
    return table


def story(parsed, style):
    flow, heading = [], ''
    for kind, content in parsed:
        if kind in ('title', 'lead'):
            flow.append(Paragraph(inline(content), style[kind]))
        elif kind == 'heading':
            heading = content
            if content != 'Wichtig':
                flow.append(Paragraph(inline(content), style['heading']))
        elif kind == 'steps':
            for number, step in enumerate(content, 1):
                row = Table([[Paragraph(str(number), style['number']), Paragraph(inline(step), style['body'])]], colWidths=[10 * mm, WIDTH - 10 * mm])
                flow += [padded(row, ('BACKGROUND', (0, 0), (0, 0), PURPLE), ('BOX', (0, 0), (-1, -1), .35, LINE)), Spacer(1, 5)]
        elif kind == 'table':
            header, rows = content[0], content[1:]
            columns = len(header)
            if columns == 2 and len(rows) == 1 and not heading:
                # Kopfkasten unter dem Titel: Beschriftung fett über dem Wert.
                cells = [Paragraph(f'<b>{inline(name)}</b><br/>{inline(value)}', style['body']) for name, value in zip(header, rows[0])]
                flow += [padded(Table([cells], colWidths=[WIDTH / 2] * 2), ('BACKGROUND', (0, 0), (-1, -1), SOFT), ('BOX', (0, 0), (-1, -1), .6, PURPLE)), Spacer(1, 8)]
            else:
                data = [[Paragraph(f'<b>{inline(cell)}</b>', style['body']) for cell in header]]
                data += [[Paragraph(inline(cell), style['small']) for cell in row] for row in rows]
                widths = [51 * mm, WIDTH - 51 * mm] if columns == 2 else [WIDTH / columns] * columns
                flow += [padded(Table(data, colWidths=widths), ('BACKGROUND', (0, 0), (-1, 0), SOFT), ('GRID', (0, 0), (-1, -1), .3, LINE)), Spacer(1, 10)]
        elif heading == 'Wichtig':
            notice = Table([[Paragraph(f'<b>Wichtig:</b> {inline(content)}', style['notice'])]], colWidths=[WIDTH])
            flow += [padded(notice, ('BACKGROUND', (0, 0), (-1, -1), HexColor('#edf8f3')), ('BOX', (0, 0), (-1, -1), .6, GREEN)), Spacer(1, 8)]
        else:
            flow.append(Paragraph(inline(content), style['body']))
    return flow


def main():
    parser = argparse.ArgumentParser(description='Bug-Empfänger-Anleitung als PDF erzeugen.')
    parser.add_argument('--output', type=Path, default=OUTPUT, help='Zieldatei (Standard: build/hall-of-games/BUG-EMPFAENGER-ANLEITUNG.pdf)')
    output = parser.parse_args().output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    document = SimpleDocTemplate(str(output), pagesize=A4, leftMargin=19 * mm, rightMargin=19 * mm, topMargin=17 * mm, bottomMargin=16 * mm,
                                 title='Hall of Games – Bug-Empfänger', author='Solvex', invariant=1)
    document.build(story(blocks(SOURCE.read_text(encoding='utf-8')), styles()))
    print(f'PDF erzeugt: {output}')


if __name__ == '__main__':
    main()
