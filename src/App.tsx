import { useRef, useState, type KeyboardEvent } from 'react';
import { version } from '../package.json';
import Decomposition from './features/analyzer/Decomposition';
import { usePreviewPlayback } from './features/analyzer/usePreviewPlayback';
import Equalizer from './features/equalizer/Equalizer';
import Recorder from './features/recorder/Recorder';
import { useRecorder } from './features/recorder/useRecorder';
import Synthesis from './features/synthesizer/Synthesis';
import { recordingStorage, type RecordingStorage } from './storage/recordings';

const tabs = [
  ['recorder', 'Nahrávání a spektrum'],
  ['fourier', 'Fourierův rozklad'],
  ['synthesis', 'Skládání vln'],
  ['equalizer', 'Ekvalizér'],
] as const;

export default function App({
  storage = recordingStorage,
}: {
  storage?: RecordingStorage;
}) {
  const recorder = useRecorder(storage);
  const preview = usePreviewPlayback();
  const [selected, setSelected] = useState(0);
  const [openedSynthesis, setOpenedSynthesis] = useState(false);
  const [openedEqualizer, setOpenedEqualizer] = useState(false);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const pcm = 'pcm' in recorder.state ? recorder.state.pcm : undefined;

  function select(index: number) {
    if (index === selected) return;
    preview.stop();
    recorder.pause();
    if (
      [
        'requesting-permission',
        'initializing',
        'recording',
        'processing',
      ].includes(recorder.state.status)
    )
      recorder.reset();
    if (tabs[index][0] === 'synthesis') setOpenedSynthesis(true);
    if (tabs[index][0] === 'equalizer') setOpenedEqualizer(true);
    setSelected(index);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    const target = next[event.key as keyof typeof next];
    select(target);
    buttons.current[target]?.focus();
  }

  return (
    <main className="shell">
      <header className="intro">
        <p className="version">Vývojová verze {version}</p>
        <h1>SINE</h1>
        <p className="subtitle">Interaktivní laboratoř zvuku</p>
        <p className="description">
          Nahraj zvuk z mikrofonu, prozkoumej jeho frekvence nebo si slož
          vlastní vlnu.
        </p>
        <div
          className="intro-nav"
          role="tablist"
          aria-label="Zvukové experimenty"
        >
          {tabs.map(([id, title], index) => (
            <button
              key={id}
              ref={(node) => {
                buttons.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={selected === index}
              aria-controls={id}
              tabIndex={selected === index ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={(event) => navigate(event, index)}
            >
              {title}
            </button>
          ))}
        </div>
      </header>
      <div
        id="recorder"
        role="tabpanel"
        aria-labelledby="tab-recorder"
        hidden={selected !== 0}
      >
        <Recorder recorder={recorder} />
      </div>
      <div
        id="fourier"
        role="tabpanel"
        aria-labelledby="tab-fourier"
        hidden={selected !== 1}
      >
        <div className="recorder">
          {pcm ? (
            <Decomposition pcm={pcm} preview={preview} />
          ) : (
            <>
              <h2>Fourierův rozklad</h2>
              <p>
                {recorder.storageState === 'loading'
                  ? 'Načítám uloženou nahrávku…'
                  : 'Nejprve nahraj zvuk, který chceš rozložit na jeho frekvence.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  select(0);
                  buttons.current[0]?.focus();
                }}
              >
                Přejít na nahrávání
              </button>
            </>
          )}
        </div>
      </div>
      <div
        id="synthesis"
        role="tabpanel"
        aria-labelledby="tab-synthesis"
        hidden={selected !== 2}
      >
        {openedSynthesis && <Synthesis preview={preview} />}
      </div>
      <div
        id="equalizer"
        role="tabpanel"
        aria-labelledby="tab-equalizer"
        hidden={selected !== 3}
      >
        {openedEqualizer && (
          <Equalizer
            pcm={pcm}
            preview={preview}
            onGoToRecording={() => {
              select(0);
              buttons.current[0]?.focus();
            }}
          />
        )}
      </div>
    </main>
  );
}
