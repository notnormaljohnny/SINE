import { useEffect, useRef } from 'react';
import { MAX_RECORDING_SECONDS } from '../../dsp/pcm';
import Decomposition from '../analyzer/Decomposition';
import Spectrum from '../analyzer/Spectrum';
import { usePreviewPlayback } from '../analyzer/usePreviewPlayback';
import Waveform from './Waveform';
import { useRecorder } from './useRecorder';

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

export default function Recorder() {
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
    reset,
  } = useRecorder();
  const previewPlayback = usePreviewPlayback();
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    let reserved = 0;
    const observer = new ResizeObserver(() => {
      // Retain the section's footprint when a state temporarily removes graphs.
      const height = Math.ceil(element.getBoundingClientRect().height);
      if (height <= reserved) return;
      reserved = height;
      element.style.minBlockSize = `${reserved}px`;
    });
    observer.observe(element);
    return () => observer.disconnect();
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
      id="recorder"
      aria-labelledby="recorder-title"
    >
      <h2 id="recorder-title">Nahrávání mikrofonem</h2>
      <p>
        Mikrofon zachytí zvuk jako řadu vzorků. Nahrajte až pět sekund a
        prozkoumejte, kolik vzorků vzniklo. Záznam zůstává v tomto prohlížeči.
      </p>
      <p role="status">{statusText[state.status]}</p>
      {state.status === 'error' && (
        <p className="recorder-error" role="alert">
          {state.message}
        </p>
      )}
      <div className="recorder-controls">
        <button
          type="button"
          onClick={() => {
            previewPlayback.stop();
            void record();
          }}
          disabled={busy}
        >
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
                previewPlayback.stop();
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
            <button
              type="button"
              onClick={() => {
                previewPlayback.stop();
                reset();
              }}
            >
              Smazat nahrávku
            </button>
          </>
        )}
      </div>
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
          <Spectrum pcm={pcm} offset={offset} position={position} />
          <Decomposition
            pcm={pcm}
            preview={previewPlayback}
            pauseRecordingPlayback={pause}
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
