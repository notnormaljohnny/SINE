import LearningNote from '../education/LearningNote';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_EQ } from '../../dsp/equalizer';
import { MAX_RECORDING_SECONDS } from '../../dsp/pcm';
import Spectrum from '../analyzer/Spectrum';
import Waveform from './Waveform';
import type { useRecorder } from './useRecorder';

const statusText = {
  idle: 'Připraveno k nahrávání.',
  'requesting-permission': 'Čeká se na oprávnění k mikrofonu.',
  initializing: 'Připravuji mikrofon.',
  recording: 'Probíhá nahrávání.',
  processing: 'Zpracovává se záznam.',
  ready: 'Nahrávka je připravena.',
  playing: 'Probíhá přehrávání.',
  paused: 'Přehrávání je pozastavené.',
  error: 'Došlo k chybě.',
};
const number = new Intl.NumberFormat('cs-CZ');
const seconds = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 3 });

export default function Recorder({
  recorder,
}: {
  recorder: ReturnType<typeof useRecorder>;
}) {
  const {
    state,
    record,
    stopRecording,
    play,
    pause,
    stopPlayback,
    seek,
    offset,
    position,
    setEqualizer,
    taps,
    reset,
    storageState,
    removeRecording,
    retryStorage,
  } = recorder;
  const [eq, setEqState] = useState({
    settings: DEFAULT_EQ,
    preset: 0 as number | null,
  });
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    let reserved = 0;
    let pending: number | undefined;
    const observer = new ResizeObserver(() => {
      // Retain the section's footprint when a state temporarily removes graphs.
      const height = Math.ceil(element.getBoundingClientRect().height);
      if (height <= reserved) return;
      reserved = height;
      if (pending !== undefined) cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        pending = undefined;
        element.style.minBlockSize = `${reserved}px`;
      });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (pending !== undefined) cancelAnimationFrame(pending);
    };
  }, []);
  const pcm = 'pcm' in state ? state.pcm : undefined;
  const busy = [
    'requesting-permission',
    'initializing',
    'recording',
    'processing',
    'playing',
  ].includes(state.status);

  return (
    <section
      ref={section}
      className="recorder"
      aria-labelledby="recorder-title"
    >
      <h2 id="recorder-title">Nahrávání mikrofonem</h2>
      <p>
        Nahraj až {MAX_RECORDING_SECONDS} sekund. Nahrávka zůstává uložená v
        tomto zařízení.
      </p>
      <LearningNote topic="Nahrávání">
        <p>
          Zvuk rozkmitá citlivou část mikrofonu. Mikrofon tento pohyb převede na
          elektrický signál a počítač jej uloží jako řadu čísel, kterým říkáme
          vzorky.
        </p>
        <p>
          V grafu běží čas zleva doprava. Výška křivky ukazuje relativní hodnotu
          zaznamenaného signálu. Akustický tlak v pascalech by vyžadoval
          kalibrované měření.
        </p>
      </LearningNote>
      <p
        role="status"
        className={
          state.status === 'recording'
            ? 'recorder-status--recording'
            : undefined
        }
      >
        {statusText[state.status]}
      </p>
      {state.status === 'error' && (
        <p className="recorder-error" role="alert">
          {state.message}
        </p>
      )}
      {storageState === 'loading' && <p>Kontroluji uloženou nahrávku…</p>}
      {storageState === 'pending' && (
        <p aria-live="polite">Aktualizuji místní úložiště…</p>
      )}
      {storageState === 'load-error' && (
        <p role="alert">
          Uloženou nahrávku se nepodařilo načíst. Nahrávání je stále dostupné.
        </p>
      )}
      {storageState === 'save-error' && (
        <p role="alert">
          Nahrávku se nepodařilo uložit. Nový záznam je dostupný do zavření nebo
          obnovení stránky. V úložišti může zůstat předchozí nahrávka.
        </p>
      )}
      {storageState === 'delete-error' && (
        <p role="alert">
          Nahrávku se nepodařilo smazat z úložiště. Po obnovení se může znovu
          načíst.
        </p>
      )}
      <div className="recorder-controls">
        {storageState === 'load-error' && (
          <button type="button" onClick={removeRecording} disabled={busy}>
            Smazat uloženou nahrávku
          </button>
        )}
        {(storageState === 'save-error' || storageState === 'delete-error') && (
          <button type="button" onClick={retryStorage}>
            {storageState === 'save-error'
              ? 'Zkusit uložit znovu'
              : 'Zkusit smazat znovu'}
          </button>
        )}
        <button type="button" onClick={record} disabled={busy}>
          {pcm ? 'Nahrát znovu' : 'Spustit nahrávání'}
        </button>
        {state.status === 'recording' && (
          <button type="button" onClick={stopRecording}>
            Zastavit nahrávání
          </button>
        )}
        {(state.status === 'requesting-permission' ||
          state.status === 'initializing' ||
          state.status === 'processing') && (
          <button type="button" onClick={reset}>
            Zrušit
          </button>
        )}
        {pcm && (
          <>
            <button
              type="button"
              onClick={() => {
                if (state.status === 'playing') pause();
                else void play();
              }}
            >
              {state.status === 'playing'
                ? 'Pozastavit'
                : state.status === 'paused'
                  ? 'Pokračovat'
                  : 'Přehrát nahrávku'}
            </button>
            {(state.status === 'playing' || state.status === 'paused') && (
              <button type="button" onClick={stopPlayback}>
                Zastavit přehrávání
              </button>
            )}
            <button type="button" onClick={removeRecording}>
              Smazat nahrávku
            </button>
          </>
        )}
      </div>
      <p>
        Tip: Pro experimentování s ekvalizérem zkus nahrát krátkou větu, několik
        různých zvuků nebo hudební nástroj. Na složitějším zvuku lépe uslyšíš
        rozdíly mezi basy, středy a výškami.
      </p>
      {!pcm && (
        <p>
          Zvukové předvolby najdeš nad frekvenčním spektrem hotové nahrávky.
        </p>
      )}
      {state.status === 'recording' && (
        <label className="recording-time">
          Zbývající čas{' '}
          <span>{seconds.format(Math.ceil(state.remaining * 10) / 10)} s</span>
          <progress value={state.remaining} max={MAX_RECORDING_SECONDS} />
        </label>
      )}
      {state.status === 'recording' &&
        (state.analyser || state.preview ? (
          <Waveform live analyser={state.analyser} preview={state.preview} />
        ) : (
          <p>
            Živý náhled není dostupný. Po dokončení se zobrazí průběh nahrávky.
          </p>
        ))}
      {pcm && (
        <>
          <Waveform
            pcm={pcm}
            offset={offset}
            position={position}
            onSeek={seek}
          />
          <Spectrum
            pcm={pcm}
            offset={offset}
            position={position}
            equalizer={eq.settings}
            preset={eq.preset}
            onEqualizer={(settings, preset) => {
              setEqualizer(settings);
              setEqState({ settings, preset });
            }}
            taps={taps}
          />
        </>
      )}
      {pcm && (
        <dl className="signal-details">
          <div>
            <dt>Délka</dt>
            <dd>{seconds.format(pcm.duration)} s</dd>
          </div>
          <div>
            <dt>Vzorkovací frekvence</dt>
            <dd>{number.format(pcm.sampleRate)} Hz</dd>
          </div>
          <div>
            <dt>Počet kanálů</dt>
            <dd>{number.format(pcm.channelCount)}</dd>
          </div>
          <div>
            <dt>Vzorky na kanál</dt>
            <dd>{number.format(pcm.frameCount)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
