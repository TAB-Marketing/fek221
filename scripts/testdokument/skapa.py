"""Skapar påhittade fakturor och packlistor med olika layout till tests/pdf/. Kräver reportlab, Chrome och LibreOffice.
Kör: python3 scripts/testdokument/skapa.py"""
import os, subprocess, tempfile
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'tests', 'pdf')
TMP = tempfile.mkdtemp()

def chrome(name, html):
    src = os.path.join(TMP, name + '.html'); open(src, 'w').write('<meta charset=utf-8>' + html)
    subprocess.run(['google-chrome', '--headless', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', f'--print-to-pdf={OUT}/{name}.pdf', src], check=True, capture_output=True)
def office(name, html):
    src = os.path.join(TMP, name + '.html'); open(src, 'w').write('<meta charset=utf-8>' + html)
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf:writer_web_pdf_Export', '--outdir', OUT, src], check=True, capture_output=True)
def table(head, rows, foot=''):
    return '<table><tr>' + ''.join(f'<th>{h}</th>' for h in head) + '</tr>' + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows) + foot + '</table>'

# 1. Kinesisk leverantör: centrerade celler, brutna rubriker, flerradiga beskrivningar och frakt före totalen
R1 = [('1', 'KS-4120', 'Office chair Ergo 300, swivel, height adjustable, steel and aluminium base, textile upholstery', '9401 39 00', 'China', '300', '46.80', '14,040.00'),
      ('2', 'SB-2210', 'Height adjustable desk, steel frame', '9403 10 58', 'China', '120', '142.50', '17,100.00'),
      ('3', 'LP-0815', 'LED panel luminaire, plastic housing, 40 W, 600 x 600 mm', '9405 11 40', 'Vietnam', '1,250', '8.96', '11,200.00')]
chrome('faktura-kina', '<style>body{font:11px Arial}table{border-collapse:collapse;width:100%}td,th{border:1px solid #333;padding:4px;text-align:center}</style><h1 style="text-align:center">COMMERCIAL INVOICE</h1><p>Seller: Ningbo Example Furniture Co., Ltd., Ningbo, China</p><p>Buyer: Nordic Trade AB, Göteborg, Sweden</p><p>Invoice No: NB-26-1107 &nbsp;&nbsp; Date: 2026-12-01</p><p>Terms of delivery: FOB Ningbo</p>'
  + table(['No.', 'Item<br>No.', 'Description of goods', 'H.S.<br>Code', 'Country of<br>Origin', 'Quantity<br>(PCS)', 'Unit Price<br>(USD)', 'Amount<br>(USD)'], R1,
          '<tr><td colspan=7 style="text-align:right">Freight</td><td>850.00</td></tr><tr><td colspan=5><b>TOTAL</b></td><td>1,670</td><td></td><td>43,190.00</td></tr>') + '<p>Say US dollars forty three thousand one hundred ninety only.</p><p>Bank: Example Bank, account 1234 5678 9012, SWIFT EXAMCNBJ</p>')
# 2. Packlista på liggande sida med kollin, antal per kartong, netto, brutto och volym
chrome('packlista-liggande', '<style>@page{size:A4 landscape}body{font:11px Verdana}table{width:100%}td,th{padding:3px 8px;text-align:left}td:nth-child(n+4){text-align:right}</style><h2>PACKING LIST</h2><p>Shipper: Ningbo Example Furniture Co., Ltd.</p><p>Consignee: Nordic Trade AB, Göteborg</p><p>Packing List No: PL-1107 Date: 2026-12-01</p>'
  + table(['Marks', 'Item No.', 'Description', 'CTNS', 'QTY/CTN', 'TOTAL QTY', 'N.W. (KGS)', 'G.W. (KGS)', 'CBM'],
          [('N/M', 'KS-4120', 'Office chair Ergo 300', '150', '2', '300 PCS', '3,720.0', '4,150.0', '38.20'), ('N/M', 'SB-2210', 'Height adjustable desk', '120', '1', '120 PCS', '4,560.0', '4,920.0', '21.60'), ('N/M', 'LP-0815', 'LED panel luminaire', '125', '10', '1,250 PCS', '3,000.0', '3,310.0', '15.75')],
          '<tr><td>TOTAL:</td><td></td><td></td><td>395</td><td></td><td>1,670 PCS</td><td>11,280.0</td><td>12,380.0</td><td>75.55</td></tr>'))
# 3. Svensk faktura från LibreOffice: decimalkomma, enhet i egen kolumn, delsumma och moms
office('faktura-svensk', '<h1>FAKTURA</h1><p>Säljare: Exempel Industri AB, Borås</p><p>Köpare: Nordic Trade AB, Göteborg</p><p>Fakturanr: 88121</p><p>Fakturadatum: 2026-12-03</p>'
  + table(['Artikelnr', 'Benämning', 'Antal', 'Enhet', 'À-pris', 'Belopp'], [('TR-1001', 'Tröja, stickad, bomull', '1 200', 'st', '84,50', '101 400,00'), ('HA-2002', 'Handduk, frotté', '450', 'st', '32,25', '14 512,50'), ('HA-2003', 'Handduk, frotté, stor', '80', 'st', '61,00', '4 880,00')])
  + '<p>Delsumma 120 792,50</p><p>Moms 25 % 30 198,13</p><p>Att betala 150 990,63 SEK</p>')

def sheet(name, size=A4):
    c = canvas.Canvas(f'{OUT}/{name}.pdf', pagesize=size, invariant=1); c.setFont('Helvetica', 9); return c
def put(c, y, cells):
    for x, s, a in cells: (c.drawRightString if a == 'r' else c.drawString)(x, y, s)

# 4. Tysk talstil över tre sidor. Rubriken upprepas och mellansummor förs över mellan sidorna.
c = sheet('faktura-tre-sidor'); de = lambda n: f'{n:,.2f}'.replace(',', '_').replace('.', ',').replace('_', '.')
X = [(40, 'Pos', 'l'), (70, 'Part number', 'l'), (160, 'Description', 'l'), (370, 'Qty', 'r'), (450, 'Unit price EUR', 'r'), (540, 'Amount EUR', 'r')]
def top4(p):
    c.setFont('Helvetica-Bold', 14); c.drawString(40, 800, 'INVOICE'); c.setFont('Helvetica', 9)
    c.drawString(40, 780, 'Invoice No: 2026-4711'); c.drawString(300, 780, f'Page {p} of 3'); c.drawString(40, 766, 'Seller: Beispiel Werkzeuge GmbH, Hamburg, Germany'); c.drawString(40, 752, 'Buyer: Nordic Trade AB'); put(c, 720, X)
top4(1); y = 704; total = 0; qty = 0; page = 1
for i in range(1, 91):
    q, u = 10 * i, 1.25 + i * 0.35; a = round(q * u, 2); total += a; qty += q
    put(c, y, [(40, str(i), 'l'), (70, f'WZ-{5000 + i}', 'l'), (160, f'Combination wrench, alloy steel, {i} mm', 'l'), (370, f'{q}', 'r'), (450, de(u), 'r'), (540, de(a), 'r')]); y -= 16
    if i % 38 == 0: put(c, y - 6, [(160, 'Carried forward', 'l'), (540, de(total), 'r')]); c.showPage(); c.setFont('Helvetica', 9); page += 1; top4(page); put(c, 704, [(160, 'Brought forward', 'l'), (540, de(total), 'r')]); y = 688
put(c, y - 10, [(160, 'Total', 'l'), (370, f'{qty:,}'.replace(',', '.'), 'r'), (540, de(total), 'r')]); c.drawString(40, 60, 'Payment: 30 days net. IBAN DE00 1234 5678 9012 3456 78'); c.save()

# 5. Varukod, ursprung och vikt står under varje rad. Sida 2 saknar rubrik.
c = sheet('faktura-detaljrader'); c.setFont('Courier', 9)
c.drawString(40, 800, 'COMMERCIAL INVOICE'); c.drawString(40, 785, 'Invoice No: X-5501'); c.drawString(40, 772, 'Seller: Example Tools Inc., Chicago, USA'); c.drawString(40, 759, 'Buyer: Nordic Trade AB')
c.drawString(40, 730, 'Material       Description                      Qty UoM      Unit Price       Amount'); y = 714
rows5 = [('BM-7001', 'Cordless drill driver', 40, 89.5, '8467 21 10', 'Germany', '72'), ('BM-7002', 'Cordless drill driver, kit', 25, 129.0, '8467 21 10', 'Germany', '61.5'), ('TG-3100', 'Combination pliers', 600, 4.125, '8203 20 00', 'Taiwan', '150'), ('NY-3200', 'Combination wrench', 900, 3.2, '8204 11 00', 'Taiwan', '198')]
for i, (a, d, q, u, hs, o, n) in enumerate(rows5):
    if i == 3: c.showPage(); c.setFont('Courier', 9); y = 800
    c.drawString(40, y, f'{a:<15}{d:<30}{q:>6} {"EA":<6}{u:>12.3f}{q * u:>13,.2f}'); c.drawString(121, y - 12, f'HS code: {hs}  Origin: {o}'); c.drawString(121, y - 24, f'Net weight: {n} kg'); y -= 42
c.drawString(40, y, f'{"Total USD":<45}{1565:>6} {"":<6}{"":>12}{sum(r[2] * r[3] for r in rows5):>13,.2f}'); c.save()

# 6. Faktura och packlista i samma fil
c = sheet('faktura-och-packlista'); c.setFont('Helvetica', 9)
for t, h, f in [('COMMERCIAL INVOICE', ['Article', 'Description', 'Quantity', 'Price', 'Total'], ['2.00', '200.00', '3.00', '300.00', '500.00']), ('PACKING LIST', ['Article', 'Description', 'Quantity', 'Net weight', 'Gross weight'], ['50', '55', '60', '66', '121'])]:
    c.drawString(40, 800, t); XS = [40, 140, 330, 420, 520]
    put(c, 740, list(zip(XS, h, 'llrrr'))); put(c, 724, list(zip(XS, ['A-1', 'Mug, porcelain', '100', f[0], f[1]], 'llrrr'))); put(c, 708, list(zip(XS, ['A-2', 'Water bottle, steel', '100', f[2], f[3]], 'llrrr'))); put(c, 684, list(zip(XS, ['Total', '', '200', '' if t[0] == 'C' else '110', f[4]], 'llrrr'))); c.showPage(); c.setFont('Helvetica', 9)
c.save()

# 7. Fällor: saknat antal, dussin, tvetydigt tal, pund och ingen totalsumma
c = sheet('packlista-osaker'); c.drawString(40, 800, 'PACKING LIST'); XS = [40, 140, 330, 420, 520]
put(c, 740, list(zip(XS, ['Item No', 'Description', 'Qty', 'Net weight', 'Gross weight'], 'llrrr')))
for i, r in enumerate([['A-1', 'Mug, porcelain', '100', '1.250 kg', '1.400 kg'], ['A-2', 'Water bottle', 'TBA', '60 kg', '66 kg'], ['A-3', 'Towel', '20 doz', '44 lbs', '50 lbs'], ['', 'Assorted samples', '5', '3 kg', '4 kg']]): put(c, 724 - 16 * i, list(zip(XS, r, 'llrrr')))
c.save()

# 8. Summan i dokumentet stämmer inte med raderna, och en artikel står på två rader
c = sheet('packlista-fel-summa'); c.drawString(40, 800, 'PACKING LIST')
put(c, 740, list(zip(XS, ['Item No', 'Description', 'Qty', 'Net weight (kg)', 'Gross weight (kg)'], 'llrrr')))
for i, r in enumerate([['A-1', 'Mug, porcelain', '60', '30.0', '33.0'], ['A-1', 'Mug, porcelain', '40', '20.0', '22.0'], ['A-2', 'Water bottle', '100', '60.0', '66.0'], ['Total', '', '250', '110.0', '121.0']]): put(c, 724 - 16 * i, list(zip(XS, r, 'llrrr')))
c.save()

# 9. Stående sida som visas liggande (Rotate 90), vanligt vid utskrift från kalkylblad
c = sheet('packlista-roterad', landscape(A4)); c.setPageRotation(90); c.translate(A4[0], 0); c.rotate(90); c.setFont('Helvetica', 9); c.drawString(40, 550, 'PACKING LIST'); XS = [40, 160, 460, 580, 700]
put(c, 500, list(zip(XS, ['Style No.', 'Commodity', 'Pieces', 'Net wt', 'Gross wt'], 'llrrr')))
for i, r in enumerate([['T-900', 'T-shirt, knitted, cotton', '2,400', '384 kg', '420 kg'], ['T-901', 'Sweatshirt, knitted, cotton', '800', '360 kg', '395 kg'], ['Grand total', '', '3,200', '744 kg', '815 kg']]): put(c, 484 - 16 * i, list(zip(XS, r, 'llrrr')))
c.save()
# 10. Ingen tabell: en produkt med etiketter
c = sheet('faktura-en-produkt')
for i, s in enumerate(['COMMERCIAL INVOICE', 'Invoice No: 7788', 'Seller: Example Ltd., China', 'Article No: KS-4120', 'Description of goods: Office chair, swivel', 'Quantity: 500 pcs', 'Net weight: 6 200 kg', 'Total amount: 23 400.00 USD']): c.drawString(40, 800 - 18 * i, s)
c.save()
