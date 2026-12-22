# ClearPort

Interaktiv produktdemo av en SaaS-plattform för tullklassificering och granskning av handelsdokument. Allt körs i webbläsaren. Det finns ingen backend, ingen inloggning och ingen API-nyckel, och ingen data skickas ut.

> Demonstration. Företag, produkter, försändelser och de flesta regeländringar är påhittade. AI-svaren är simulerade med fasta regler. Tullsatser är indikativa och ska kontrolleras i Tulltaxan. ClearPort är ett beslutsstöd och ersätter inte Tullverket eller ett tullombud.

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

Klicka på **Demoläge** i sidhuvudet. Fem scenarier guidar genom appen:

1. AI-klassificering av en kontorsstol
2. Dokumentationsfel i försändelsen CP-2026-0847
3. Integration med Dynamics 365 och 250 importerade produkter
4. Regeländring som berör 12 produkter
5. Ekonomisk nytta i ROI-kalkylatorn

Högerpil går till nästa steg och Escape avslutar. **Återställ demo** tar tillbaka all data till utgångsläget. Gör det före varje genomgång, eftersom ändringar sparas i webbläsaren.

Datumet i demon är låst till 22 december 2026 så att siffror och förfallodagar alltid stämmer.

## Vad som är på riktigt

| Del | I demon |
|---|---|
| Dokumentjämförelsen | Riktig logik. Samma motor granskar exempeldokumenten och egna PDF:er, och avvikelserna är inte förbestämda. |
| Läsning av egna PDF:er | Riktig, med PDF.js. Kräver att PDF:en har text. Skannade bilder tolkas inte, utan uppgifterna fylls i för hand. |
| Klassificeringen | Regelträd för ett begränsat antal produkttyper. Svaren på följdfrågorna styr koden. |
| Bildigenkänning | Bara exempelbilderna känns igen. För egna bilder väljer användaren produkttyp. |
| Säkerhetsnivå | Satt för hand per utfall. Inte uppmätt träffsäkerhet. |
| ERP, frakt och tulldatabaser | Simulerade. |
| Produktbilder | Renderade i 3D med `scripts/produktbilder/render.py`. |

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
