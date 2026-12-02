import { version } from '../package.json';
import Synthesis from './features/synthesizer/Synthesis';
import Recorder from './features/recorder/Recorder';

export default function App() {
  return (
    <main className="shell">
      <header className="intro">
        <p className="version">Vývojová verze {version}</p>
        <h1>SINE</h1>
        <p className="subtitle">Interaktivní laboratoř zvuku</p>
        <p className="description">
          Nahraj zvuk z mikrofonu, sleduj jeho průběh a poslechni si výsledek.
        </p>
        <nav className="intro-nav" aria-label="Navigace">
          <a href="#recorder">Nahrávání mikrofonem</a>
          <a href="#synthesis">Skládání vln</a>
        </nav>
      </header>
      <Recorder />
      <Synthesis />
    </main>
  );
}
