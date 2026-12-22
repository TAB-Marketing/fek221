import { RULE_VERSION, tariff } from '@/data/nomenclature'
import { generateErpImport } from '@/data/products'
import { classify } from '@/engine/classify'
import { reviewDocuments } from '@/engine/documents'
import { extractDocument } from '@/lib/extract'
import type { ClassificationProvider, DocumentReviewer, ErpConnector, TariffSource } from './ports'

/** Lokal, deterministisk ersättare för en AI-modell. Gör inga nätverksanrop. */
export const classifier: ClassificationProvider = {
  name: 'Lokal regelmodell (demo)', simulated: true,
  async analyseImage(file) {
    const bmp = await createImageBitmap(file)
    const c = document.createElement('canvas')
    c.width = c.height = 24
    const g = c.getContext('2d')!
    g.drawImage(bmp, bmp.width * 0.25, bmp.height * 0.25, bmp.width * 0.5, bmp.height * 0.5, 0, 0, 24, 24)
    const d = g.getImageData(0, 0, 24, 24).data
    let r = 0, gr = 0, b = 0
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2] }
    const n = d.length / 4
    // Ingen igenkänning av egna bilder i demoläget: användaren bekräftar i stället vad bilden visar.
    return { width: bmp.width, height: bmp.height, colour: colourName(r / n, gr / n, b / n), recognised: false }
  },
  async classify(p, a, ctx, threshold) { return classify(p, a, ctx, threshold) },
}
export function colourName(r: number, g: number, b: number) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  if (max - min < 24) return max > 200 ? 'vit eller ljusgrå' : max > 90 ? 'grå' : 'svart eller mörkgrå'
  if (max === r) return g > b + 25 ? (g > 140 ? 'gul eller beige' : 'brun eller orange') : 'röd'
  return max === g ? 'grön' : 'blå'
}
export const reviewer: DocumentReviewer = { extract: extractDocument, async review(input) { return reviewDocuments(input) } }
export const dynamics: ErpConnector = { id: 'd365', async fetchProducts() { return generateErpImport() }, async pushCodes(rows) { return { written: rows.length } } }
export const tariffSource: TariffSource = { version: RULE_VERSION, async lookup(c) { return tariff(c) } }
