# ClearPort

Interaktiv produktdemo av en SaaS-plattform för tullklassificering och granskning av handelsdokument. Allt körs i webbläsaren. Det finns ingen backend, ingen inloggning och ingen API-nyckel, och ingen data skickas ut.

> Demonstration. Företag, produkter, försändelser och de flesta regeländringar är påhittade. AI-svaren är simulerade med fasta regler. Tullsatser är märkta med källa, eller som ej verifierade, och ska kontrolleras i Tulltaxan. ClearPort är ett beslutsstöd och ersätter inte Tullverket eller ett tullombud.

## Kom igång

Kräver Node.js 22 eller senare.

```bash
npm install
npm run dev          # utvecklingsläge
npm run build        # bygger till dist/
npm run build:single # en enda fil: dist-single/index.html
```

`dist-single/index.html` öppnas med dubbelklick och fungerar utan internet. Använd den som reserv på presentationsdagen.

Kontroller: `npm test`, `npm run lint` och `npm run typecheck`.

## Presentera

**Starta snabbpresentation** på dashboarden kör ett sammanhängande kundfall i tolv steg på ungefär 90 sekunder:
en kontorsstol saknar varukod, klassificeras från en bild, godkänns internt och skrivs tillbaka till Dynamics 365.
Därefter granskas försändelsens dokument, fem avvikelser hittas och rättas, och kalkylen visar den ekonomiska nyttan.

**Demoläge** i sidhuvudet innehåller dessutom fem fristående scenarier:

1. AI-klassificering av en kontorsstol
2. Dokumentationsfel i försändelsen CP-2026-0847
3. Integration med Dynamics 365 och 250 importerade produkter
4. Regeländring som berör 12 produkter
5. Ekonomisk nytta i ROI-kalkylatorn

| Tangent | Gör |
|---|---|
| Högerpil | Nästa steg |
| Vänsterpil | Föregående steg. Inget körs om och ingen data ändras. |
| P | Pausar och fortsätter |
| Escape | Avslutar |

Presentationsfältet ligger under innehållet och täcker ingenting. Under en presentation visas inga aviseringar, bara stopp.
**Återställ demo** tar tillbaka all data till utgångsläget. Gör det före varje genomgång, eftersom ändringar sparas i webbläsaren.

Datumet i demon är låst till 22 december 2026 så att siffror och förfallodagar alltid stämmer.

## Enkelhet

Menyn visar alla elva sidor i fyra grupper.
Startsidan visar fyra nyckeltal och det som kräver åtgärd. Diagrammen finns under Analys och rapporter.
Klassificeringen visar tre sätt att lägga in en vara, och de övriga fyra under **Fler sätt**.
Dokumentgranskningen börjar med en enda ruta för uppladdning.

## Utseende

Demon har två utseenden. Det ljusa med vit bakgrund är förvalt. Varje område i menyn har en egen färg (blå, grön, lila, bärnsten) som återkommer på nyckeltalen. Det mörka utseendet väljs med knappen i sidhuvudet. Solen eller månen i sidhuvudet växlar till det ljusa och tillbaka,
och valet sparas i webbläsaren. Färgerna finns på ett ställe, `src/index.css`. Rubriker och stora tal är satta i Outfit, löptext och tabeller i Inter. Varning är gul, fel är röd och godkänt är grönt i det mörka läget. Dokumentbladen visas alltid som ljusa papper.

## Skapa dokumenten ur samma uppgifter

Under Dokumentgranskning finns knappen Skapa dokumenten här. Uppgifterna anges en gång, förifyllda från försändelsen
och produktregistret, och varje dokument byggs ur samma källa. Samma uppgift kan därför inte skilja sig mellan dokumenten.
En ändring ger en ny version av alla valda dokument. Äldre versioner ligger kvar.

Varje produkt står på en egen rad med eget antal, pris, vikt, varukod och ursprung. Summorna räknas ut ur raderna.
Formuläret stoppar sammanslagna rader, dubbletter, saknade uppgifter och orimliga tal. Granskningen kontrollerar sedan
rad för rad mot försändelsen och produktregistret (`RADER` i `reviewDocuments`), även för dokument som kommer utifrån.

Handelsfaktura och packlista skapas som dokument. Konossement, CMR-fraktsedel och ursprungsintyg utfärdas av andra,
så de går inte att skapa. Raden för det saknade dokumentet har i stället knappen "Begär dokumentet", som ger ett
färdigt meddelande med samma uppgifter som fakturan och packlistan. Vid import går det till leverantören, vid export
till rederiet, transportören eller handelskammaren (`requestFor`). ClearPort skickar inget själv: texten kopieras
eller öppnas i användarens e-post. Granskningen finns kvar för dokument som kommer utifrån.
Logiken ligger i `docsFromFacts` och `factsFor` i `src/engine/documents.ts`.

## Varurader ur uppladdade PDF:er

En PDF innehåller inga tabeller, bara text med lägen. `src/lib/tableRows.ts` hittar rubrikraden på dess ord (svenska och
engelska), lär sig kolumnernas läge av raderna och samlar flerradiga celler till en rad per vara. Raderna går sedan till
samma granskning som övriga dokument.

Det som inte går att läsa säkert gissas inte. Det blir en varning i granskningen, till exempel när antalet saknas, när 1.250 kan
betyda två saker, när vikten står i pund, när filen innehåller två dokument eller när dokumentet saknar en summa att stämma av mot.
Användaren kan rätta raderna i en tabell, och rättningen loggas.

Klarar inte: skannade dokument, tabeller utan rubriker och rubriker på andra språk än svenska och engelska. Då kommer en varning.
Testfilerna i `tests/pdf/` är påhittade och skapas med `scripts/testdokument/skapa.py`.

## Boka frakt

Varje försändelse har fliken Frakt. Bokningen hämtar parter, kollin, bruttovikt, varukod och varubeskrivning ur de granskade dokumenten.
Användaren fyller bara i det som dokumenten saknar: transportör, datum, volym och om sändningen innehåller farligt gods.

- Bokningen är **simulerad**. Inget skickas, referensen börjar med `SIM-` och inga priser eller transporttider från transportörer visas. DHL, DFDS och Maersk är exempel, inte partner.
- Fel i dokumenten stoppar bokningen (`bookingBlockers` i `src/engine/freight.ts`). Konossement och CMR krävs inte, eftersom de utfärdas efter bokningen.
- Leveransvillkoret avgör vem som bokar. Vid import på DAP bokar säljaren, och då går det inte att boka här.
- Ändras dokumenten efter bokningen visas vilka uppgifter som skiljer sig.

`FreightProvider` i `src/services/ports.ts` är gränssnittet mot en transportör. En skarp version ersätter `src/services/freight.ts`
med en adapter mot en egen server, som håller avtal och nycklar och anropar transportören eller en samlingstjänst.

## Genomgående rättning

När dokumenten anger olika värden för samma uppgift visar **Gör lika i alla dokument** de värden som förekommer och var de står.
Användaren väljer ett av dem eller skriver ett nytt. Värdet införs i alla dokument som avviker, som nya versioner, och granskningen körs om.
Originalen ändras aldrig. Knappen visas bara när avvikelsen gäller en och samma uppgift.

## Ekonomiska antaganden

Kalkylens grundfall är illustrativt och inte uppmätt hos någon kund. Värdena finns på ett ställe, `src/engine/roi.ts`.

| Antagande | Värde |
|---|---|
| Försändelser per månad | 200 |
| Kontrolltid i dag | 15 minuter |
| Kontrolltid med ClearPort | 5 minuter |
| Personalkostnad | 400 kr per timme |
| Abonnemang, Business | 2 995 kr per månad |
| Införandekostnad | 0 kr |
| Undvikna dokumentfel | Räknas inte in |

Det ger 10 338 kr per månad och 124 060 kr per år efter licens. Planerna är Starter 995 kr, Business 2 995 kr och Enterprise 9 995 kr per månad.

## Vad som är på riktigt

| Del | I demon |
|---|---|
| Dokumentjämförelsen | Riktig logik. Samma motor granskar exempeldokumenten och egna PDF:er, och avvikelserna är inte förbestämda. |
| Läsning av egna PDF:er | Riktig, med PDF.js. Läser både huvuduppgifter och varurader. Kräver att PDF:en har text. Skannade bilder tolkas inte, utan uppgifterna fylls i för hand. Provad på påhittade dokument, ännu inte på riktiga kunddokument. |
| Klassificeringen | Regelträd för ett begränsat antal produkttyper. Svaren på följdfrågorna styr koden. |
| Förklaringen till en varukod | Härleds ur underlaget och regelträdet. Visar varifrån varje egenskap kommer, vägen genom tulltaxan, bortvalda alternativ och det som saknas. Lydelserna är förkortade. |
| Bildigenkänning | Bara exempelbilderna känns igen. För egna bilder väljer användaren produkttyp. |
| Säkerhetsnivå | Satt för hand per utfall. Inte uppmätt träffsäkerhet. |
| Fraktbokning | Kontrollen av dokumenten före bokning är riktig logik. Själva bokningen är simulerad. |
| ERP och tulldatabaser | Simulerade. Synkroniseringen till Dynamics 365 uppdaterar det lokala registret och registreras bara en gång. |
| Produktbilder | Renderade i 3D med `scripts/produktbilder/render.py`. |

## Tulldata med källa och datum

Tullsatserna kommer från kommissionens TARIC-filer för december 2026, publicerade 4 december. Appen visar sats, rättsakt och giltighetsdatum.
Saknas filen används värdena i `src/data/nomenclature.ts`, och de märks då **Sats ej verifierad**. Så uppdateras datan:

1. Ladda ner `Duties Import 01-99.xlsx` och gärna `Nomenclature EN.xlsx` från [TARIC-mappen på CIRCABC](https://circabc.europa.eu/w/browse/0e5f18c2-4b2f-42e9-aed4-dfe50ae1263b).
2. Ladda också ner `Geographical areas composition.xlsx` och `Measure exclusions.xlsx`. De behövs för förmåner som gäller landgrupper, till exempel GSP. Utan undantagen skulle Indien visas som berättigat till GSP för varor där landet är undantaget.
3. Kör `npm run tulldata -- "Duties Import 01-99.xlsx" "Nomenclature EN.xlsx" "Geographical areas composition.xlsx" "Measure exclusions.xlsx"`.
4. Kör `npm test`, granska ändringen i `src/data/tulldata.json` och bygg om.

Bara registrets koder sparas, så den fristående filen fungerar utan internet. Demons datum avgör vilken sats som gäller.
Filen uppdateras inte av sig själv. Filen gäller KN 2026, så läs in en ny efter 1 januari 2027. Appen visar när ursprungslandet kan ha rätt till lägre tull, men alltid som en möjlighet som normalt kräver ursprungsbevis. Kvoter, tullbefrielser,
importkontroller samt avgifterna för lågvärdesförsändelser läses inte in. Demons kalkyl räknar bara med den vanliga tullen.

| Källa | Innehåll | Villkor |
|---|---|---|
| EU-kommissionen, TARIC på CIRCABC | Tullsatser och nomenklatur i Excel, uppdateras varje månad | Kommissionens webbplats anger CC BY 4.0 med källhänvisning. Vid nedladdningen står inget eget villkor. |
| Tullverket, Tulltaxan fildistribution | Samma innehåll på svenska i XML, uppdateras varje vardag | Kostnadsfri och utan support. Specifikationen anger inget licensvillkor. Fråga Tullverket före kommersiellt bruk. |
| EUR-Lex, (EU) 2026/2163 | KN 2027, gäller från 1 januari 2027 | Den enda rättsligt giltiga texten. |

## Struktur

```
src/
  pages/     en fil per vy
  ui/        återanvändbara komponenter
  layout/    sidmeny, sidhuvud och assistent
  demo/      presentationsläget
  store/     gemensamt tillstånd, sparas i IndexedDB
  engine/    klassificering, dokumentjämförelse, ROI och assistent
  data/      genererad testdata
  services/  gränssnitt mot AI, ERP och tulldatabaser
  lib/       PDF, Excel, datum och format
tests/       enhetstester
```

`src/services/ports.ts` beskriver gränssnitten för AI, dokumentgranskning, ERP och tulldata. `src/services/demo.ts` är demoversionen. En skarp version behöver egna implementationer på en server, eftersom nycklar aldrig ska ligga i webbläsaren.
