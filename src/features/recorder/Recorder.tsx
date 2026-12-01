import { MAX_RECORDING_SECONDS } from '../../dsp/pcm';
import Spectrum from '../analyzer/Spectrum';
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
  error: 'Došlo k chybě.',
};
const number = new Intl.NumberFormat('cs-CZ');
const seconds = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 3 });

export default function Recorder() {
  const { state, record, stopRecording, play, stopPlayback, reset } =
    useRecorder();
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
          <Waveform pcm={pcm} />
          <Spectrum
            pcm={pcm}
            position={state.status === 'playing' ? state.position : undefined}
          />
        </>
      )}
      <div className="recorder-controls">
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
            {state.status === 'playing' ? (
              <button type="button" onClick={stopPlayback}>
                Zastavit přehrávání
              </button>
            ) : (
              <button type="button" onClick={play}>
                Přehrát nahrávku
              </button>
            )}
            <button type="button" onClick={reset}>
              Smazat nahrávku
            </button>
          </>
        )}
      </div>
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
