import type { FreightProvider } from './ports'
import type { Mode } from '@/data/types'

const MODES: { id: string; name: string; modes: Mode[] }[] = [
  { id: 'dhl-freight', name: 'DHL Freight', modes: ['Vägtransport'] },
  { id: 'dfds', name: 'DFDS', modes: ['Vägtransport'] },
  { id: 'dhl-gf', name: 'DHL Global Forwarding', modes: ['Sjöfrakt', 'Flygfrakt', 'Järnväg'] },
  { id: 'maersk', name: 'Maersk', modes: ['Sjöfrakt'] },
]
/**
 * Simulerad fraktbokning. Inget skickas och ingen transportör är ansluten.
 * En skarp version byter ut den här filen mot en adapter som anropar en egen server,
 * som i sin tur anropar transportören eller en samlingstjänst.
 */
export const freight: FreightProvider = {
  name: 'Simulerad fraktbokning', simulated: true,
  carriers: (mode) => MODES.filter((c) => c.modes.includes(mode)).map(({ id, name }) => ({ id, name })),
  async book(_req, key) { await new Promise((r) => setTimeout(r, 700)); return { ref: `SIM-${key}` } },
  async cancel() { /* Inget att avboka hos någon transportör i demon. */ },
}
