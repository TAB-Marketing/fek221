import { useEffect } from 'react'
import { HashRouter, Link, Outlet, Route, Routes } from 'react-router-dom'
import { Shell } from '@/layout/Shell'
import { Analytics } from '@/pages/Analytics'
import { Audit } from '@/pages/Audit'
import { Classify } from '@/pages/Classify'
import { Dashboard } from '@/pages/Dashboard'
import { Documents } from '@/pages/Documents'
import { Help } from '@/pages/Help'
import { Integrations } from '@/pages/Integrations'
import { Products } from '@/pages/Products'
import { RegulationDetail, Regulations } from '@/pages/Regulations'
import { Settings } from '@/pages/Settings'
import { NewShipment, ShipmentDetail, Shipments } from '@/pages/Shipments'
import { Tasks } from '@/pages/Tasks'
import { useStore } from '@/store/store'
import { Card, Empty, Page } from '@/ui'
import { Logo } from '@/ui/Logo'

// HashRouter gör att demon fungerar på vilken statisk server som helst och direkt från en fil på datorn.
export function App() {
  const ready = useStore((s) => s.ready)
  useEffect(() => { void useStore.getState().hydrate() }, [])
  if (!ready) return <div className="flex h-dvh items-center justify-center" role="status" aria-label="ClearPort startar"><Logo /></div>
  return (
    <HashRouter>
      <Routes>
        <Route element={<Shell><Outlet /></Shell>}>
          <Route index element={<Dashboard />} />
          <Route path="uppgifter" element={<Tasks />} />
          <Route path="klassificering" element={<Classify />} />
          <Route path="produkter" element={<Products />} />
          <Route path="dokument" element={<Documents />} />
          <Route path="forsandelser" element={<Shipments />} />
          <Route path="forsandelser/ny" element={<NewShipment />} />
          <Route path="forsandelser/:id" element={<ShipmentDetail />} />
          <Route path="regelbevakning" element={<Regulations />} />
          <Route path="regelbevakning/:id" element={<RegulationDetail />} />
          <Route path="analys" element={<Analytics />} />
          <Route path="historik" element={<Audit />} />
          <Route path="integrationer" element={<Integrations />} />
          <Route path="installningar" element={<Settings />} />
          <Route path="hjalp" element={<Help />} />
          <Route path="*" element={<Page title="Sidan finns inte"><Card><Empty title="Adressen leder ingenstans"><Link to="/" className="font-medium text-cobalt-700 hover:underline">Gå till dashboarden</Link></Empty></Card></Page>} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
