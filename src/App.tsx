import { useApp, type Screen } from './state/store.ts'
import { Purpose } from './components/Purpose.tsx'
import { Journey } from './components/Journey.tsx'
import { IceLab } from './components/IceLab.tsx'
import { ExplainPanel } from './components/Explain.tsx'
import { Broken, Safe } from './components/Safe.tsx'
const TABS: [Screen, string][] = [['purpose', '何のため？'], ['journey', '地球を通る'], ['ice', '氷の中']]
export function App() {
  const { screen, set } = useApp()
  return (
    <div className="app">
      <header className="top"><h1>Neutrino Explorer</h1>
        <nav aria-label="画面">{TABS.map(([id, label]) => <button key={id} aria-current={screen === id ? 'page' : undefined} onClick={() => set({ screen: id, explainId: null })}>{label}</button>)}</nav>
        <small>IceCubeを学ぶ非公式の教育アプリ</small></header>
      <Safe key={screen} fallback={<Broken />}>{screen === 'purpose' ? <Purpose /> : screen === 'journey' ? <Journey /> : <IceLab />}</Safe>
      <Safe fallback={null}><ExplainPanel /></Safe>
    </div>
  )
}
