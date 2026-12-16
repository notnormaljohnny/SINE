import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { version } from '../package.json';
import Decomposition from './features/analyzer/Decomposition';
import { usePreviewPlayback } from './features/analyzer/usePreviewPlayback';
import LearningModule from './features/education/LearningModule';
import type {
  Experiment,
  WavePresetId,
} from './features/education/lessonCatalog';
import SoundPhysics from './features/education/physics/SoundPhysics';
import Recorder from './features/recorder/Recorder';
import { useRecorder } from './features/recorder/useRecorder';
import Synthesis from './features/synthesizer/Synthesis';
import { recordingStorage, type RecordingStorage } from './storage/recordings';

const tabs = [
  ['physics', 'Fyzika zvuku'],
  ['recorder', 'Nahrávání a spektrum'],
  ['fourier', 'Fourierův rozklad'],
  ['synthesis', 'Skládání vln'],
] as const;

type Tab = (typeof tabs)[number][0];

export default function App({
  storage = recordingStorage,
}: {
  storage?: RecordingStorage;
}) {
  const recorder = useRecorder(storage);
  const preview = usePreviewPlayback();
  const [selected, setSelected] = useState<Tab>('physics');
  const [physicsSection, setPhysicsSection] = useState<
    'simulation' | 'learning'
  >('simulation');
  const [openedLearning, setOpenedLearning] = useState(false);
  const [experimentReturn, setExperimentReturn] = useState<string>();
  const [focusId, setFocusId] = useState<string>();
  const [presetRequest, setPresetRequest] = useState<{
    id: WavePresetId;
    revision: number;
  }>();
  const [openedSynthesis, setOpenedSynthesis] = useState(false);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const pcm = 'pcm' in recorder.state ? recorder.state.pcm : undefined;

  const recordingInProgress = [
    'requesting-permission',
    'initializing',
    'recording',
    'processing',
  ].includes(recorder.state.status);
  const inLearning = selected === 'physics' && physicsSection === 'learning';

  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    setFocusId(undefined);
  }, [focusId]);

  function openExperiment({ target }: Experiment, returnId: string) {
    setExperimentReturn(returnId);
    if (target.tool === 'physics') setPhysicsSection('simulation');
    if (target.tool === 'synthesis') {
      setPresetRequest((previous) => ({
        id: target.preset,
        revision: (previous?.revision ?? 0) + 1,
      }));
    }
    const destination = target.tool === 'equalizer' ? 'recorder' : target.tool;
    select(destination);
    setFocusId(
      target.tool === 'equalizer' && pcm ? 'spectrum-title' : destination,
    );
  }

  function returnToLesson() {
    setPhysicsSection('learning');
    select('physics');
    setFocusId(experimentReturn);
    setExperimentReturn(undefined);
  }

  function select(tab: Tab) {
    if (tab === selected) return;
    preview.stop();
    recorder.pause();
    if (recordingInProgress) recorder.reset();
    if (tab === 'synthesis') setOpenedSynthesis(true);
    setSelected(tab);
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
    select(tabs[target][0]);
    buttons.current[target]?.focus();
  }

  return (
    <main className="shell">
      <header>
        <p className="version">Vývojová verze {version}</p>
        <h1>SINE</h1>
        <p>Interaktivní laboratoř zvuku</p>
        <p className="description">
          Prozkoumej, jak se šíří zvuk. Pak nahraj a rozeber vlastní zvuk nebo
          si slož vlnu ze sinusoid.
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
              aria-selected={selected === id}
              aria-controls={id}
              tabIndex={selected === id ? 0 : -1}
              onClick={() => select(id)}
              onKeyDown={(event) => navigate(event, index)}
            >
              {title}
            </button>
          ))}
        </div>
      </header>
      {experimentReturn && !inLearning && (
        <div className="education-return">
          <button
            type="button"
            disabled={recordingInProgress}
            onClick={returnToLesson}
          >
            Zpět k lekci
          </button>
          {recordingInProgress && (
            <span> Nejdřív ukonči nebo zruš nahrávání.</span>
          )}
        </div>
      )}
      <div
        id="physics"
        role="tabpanel"
        aria-labelledby="tab-physics"
        hidden={selected !== 'physics'}
        tabIndex={-1}
      >
        <nav className="intro-nav" aria-label="Části Fyziky zvuku">
          <button
            type="button"
            aria-pressed={physicsSection === 'simulation'}
            onClick={() => setPhysicsSection('simulation')}
          >
            Simulace
          </button>
          <button
            type="button"
            aria-pressed={physicsSection === 'learning'}
            onClick={() => {
              setOpenedLearning(true);
              setPhysicsSection('learning');
              setExperimentReturn(undefined);
            }}
          >
            Výuka
          </button>
        </nav>
        <div hidden={physicsSection !== 'simulation'}>
          <SoundPhysics
            active={selected === 'physics' && physicsSection === 'simulation'}
          />
        </div>
        <div hidden={physicsSection !== 'learning'}>
          {openedLearning && (
            <LearningModule active={inLearning} onExperiment={openExperiment} />
          )}
        </div>
      </div>
      <div
        id="recorder"
        role="tabpanel"
        aria-labelledby="tab-recorder"
        hidden={selected !== 'recorder'}
        tabIndex={-1}
      >
        <Recorder recorder={recorder} />
      </div>
      <div
        id="fourier"
        role="tabpanel"
        aria-labelledby="tab-fourier"
        hidden={selected !== 'fourier'}
        tabIndex={-1}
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
                  select('recorder');
                  buttons.current[
                    tabs.findIndex(([id]) => id === 'recorder')
                  ]?.focus();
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
        hidden={selected !== 'synthesis'}
        tabIndex={-1}
      >
        {openedSynthesis && (
          <Synthesis
            key={presetRequest?.revision ?? 0}
            initialPreset={presetRequest?.id}
            preview={preview}
          />
        )}
      </div>
    </main>
  );
}
