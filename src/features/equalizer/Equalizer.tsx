import { useMemo, useState } from 'react';
import {
  EQ_BANDS,
  EQ_LIMIT,
  EQ_PRESETS,
  equalize,
  type EqGains,
} from '../../dsp/equalizer';
import type { PcmSignal } from '../../dsp/pcm';
import { formatFrequency } from '../analyzer/spectrumScale';
import type { usePreviewPlayback } from '../analyzer/usePreviewPlayback';
import EqualizerSpectrum from './EqualizerSpectrum';

const decibels = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });
const signedDb = new Intl.NumberFormat('cs-CZ', { signDisplay: 'exceptZero' });

export default function Equalizer({
  pcm,
  preview,
  onGoToRecording,
}: {
  pcm?: PcmSignal;
  preview: ReturnType<typeof usePreviewPlayback>;
  onGoToRecording: () => void;
}) {
  const [gains, setGains] = useState(EQ_PRESETS[0].gains);
  const preset = EQ_PRESETS.findIndex((entry) =>
    entry.gains.every((gain, band) => gain === gains[band]),
  );
  const filtered = useMemo(() => pcm && equalize(pcm, gains), [pcm, gains]);
  const active =
    preview.active === 'eq-original' || preview.active === 'eq-filtered';

  function change(next: EqGains) {
    preview.stop();
    setGains(next);
  }

  return (
    <section className="recorder" aria-labelledby="equalizer-title">
      <h2 id="equalizer-title">Ekvalizér</h2>
      <p>
        Ekvalizér mění hlasitost různých částí spektra. Kladná hodnota v dB
        pásmo zesílí, záporná ho zeslabí. Mezi pásmy jsou plynulé přechody.
      </p>
      {!pcm || !filtered ? (
        <>
          <p>Nejprve nahrajte zvuk, na kterém chcete vyzkoušet ekvalizér.</p>
          <button type="button" onClick={onGoToRecording}>
            Přejít na nahrávání
          </button>
        </>
      ) : (
        <>
          <div className="recorder-controls">
            <label>
              Předvolba{' '}
              <select
                value={preset}
                onChange={(event) =>
                  change(EQ_PRESETS[Number(event.currentTarget.value)].gains)
                }
              >
                {preset === -1 && (
                  <option value={-1} disabled>
                    Vlastní
                  </option>
                )}
                {EQ_PRESETS.map(({ name }, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={preset === 0}
              onClick={() => change(EQ_PRESETS[0].gains)}
            >
              Vrátit výchozí nastavení
            </button>
          </div>
          <div className="equalizer-bands">
            {EQ_BANDS.map(({ name, hz, description }, band) => (
              <label key={name}>
                <span>
                  {name} · {formatFrequency(hz)}
                </span>
                <span>{description}</span>
                <input
                  type="range"
                  min={-EQ_LIMIT}
                  max={EQ_LIMIT}
                  step={1}
                  value={gains[band]}
                  aria-label={name}
                  aria-valuetext={`${signedDb.format(gains[band])} dB`}
                  disabled={hz >= pcm.sampleRate / 2}
                  onChange={(event) => {
                    const next: EqGains = [...gains];
                    next[band] = event.currentTarget.valueAsNumber;
                    change(next);
                  }}
                />
                <span>{signedDb.format(gains[band])} dB</span>
                {hz >= pcm.sampleRate / 2 && <span>Mimo rozsah nahrávky.</span>}
              </label>
            ))}
          </div>
          <p>
            Předvolby ilustrují změny spektra. Potlačením výšek napodobíme
            tlumený dojem zvuku pod vodou. Vysílačka a telefon propouštějí užší
            část spektra, ve které je řeč stále srozumitelná.
          </p>
          <div className="recorder-controls">
            <button
              type="button"
              aria-pressed={preview.active === 'eq-original'}
              onClick={() => void preview.play('eq-original', pcm)}
            >
              Přehrát původní zvuk
            </button>
            <button
              type="button"
              aria-pressed={preview.active === 'eq-filtered'}
              onClick={() => void preview.play('eq-filtered', filtered.pcm)}
            >
              Přehrát upravený zvuk
            </button>
            <button type="button" disabled={!active} onClick={preview.stop}>
              Zastavit porovnání
            </button>
          </div>
          {preview.error && (
            <p role="alert">Zvuk se nepodařilo přehrát. Zkuste to znovu.</p>
          )}
          {filtered.outputGain < 1 && (
            <p role="status">
              Ochrana proti přebuzení ztišila celý upravený zvuk o{' '}
              {decibels.format(-20 * Math.log10(filtered.outputGain))} dB.
            </p>
          )}
          <EqualizerSpectrum original={pcm} filtered={filtered.pcm} />
        </>
      )}
    </section>
  );
}
