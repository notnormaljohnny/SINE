import { version } from '../package.json';
import ModuleOverview from './components/ModuleOverview';
import Recorder from './features/recorder/Recorder';

export default function App() {
  return (
    <main className="shell">
      <header className="intro">
        <p className="version">Vývojová verze {version}</p>
        <h1>SINE</h1>
        <p className="subtitle">Interaktivní laboratoř zvuku</p>
        <p className="description">
          Poznej, jak zvuk vzniká, šíří se a mění. SINE propojí výklad akustiky
          s experimenty, při kterých si zvuk poslechneš a prozkoumáš jeho průběh
          i spektrum.
        </p>
      </header>
      <ModuleOverview />
      <Recorder />
    </main>
  );
}
