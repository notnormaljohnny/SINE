import { useMemo, useState } from 'react';
import type { PlaybackPosition } from '../../audio/playback';
import WavePlot, { WAVE_COLORS } from '../../components/WavePlot';
import { decompose } from '../../dsp/decomposition';
import type { PcmSignal } from '../../dsp/pcm';

const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const time = new Intl.NumberFormat('cs-CZ', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

export default function Decomposition({
  pcm,
  offset,
  position,
}: {
  pcm: PcmSignal;
  offset: number;
  position?: PlaybackPosition;
}) {
  const [limit, setLimit] = useState<3 | 4 | 5>(3);
  const [selection, setSelection] = useState<{
    offset: number;
    seconds: number;
  }>();
  const seconds = selection?.offset === offset ? selection.seconds : offset;
  const { channels, sampleRate } = pcm;
  const result = useMemo(
    () => decompose(channels[0], sampleRate, seconds, limit),
    [channels, sampleRate, seconds, limit],
  );
  const traces =
    result?.components.map(({ waveform }, index) => ({
      samples: waveform,
      color: WAVE_COLORS[index],
    })) ?? [];
  const original = result
    ? [{ samples: result.original, color: '#b8cbd7' }]
    : [];
  const sum = result ? [{ samples: result.sum, color: '#f5cd7a' }] : [];
  const duration = (result?.frameCount ?? 0) / sampleRate;
  const plotDuration = result ? (result.frameCount - 1) / sampleRate : 0;
  let scale = 0.05;
  for (const { samples } of [...original, ...traces, ...sum]) {
    for (const value of samples) scale = Math.max(scale, Math.abs(value));
  }

  return (
    <section className="fourier-section" aria-labelledby="decomposition-title">
      <h3 id="decomposition-title">Fourierův rozklad nahrávky</h3>
      <p>
        Silné složky vybíráme ze spektra krátkého úseku mikrofonní nahrávky.
        Fáze popisuje posun kosinusu od začátku tohoto úseku.
      </p>
      <div className="recorder-controls analysis-controls">
        <label>
          Nejvýše složek{' '}
          <select
            value={limit}
            onChange={(event) => {
              const value = Number(event.currentTarget.value);
              if (value === 3 || value === 4 || value === 5) setLimit(value);
            }}
          >
            <option value={3}>3</option>
            <option value={4}>4</option>
            <option value={5}>5</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() =>
            setSelection({ offset, seconds: position?.() ?? offset })
          }
        >
          Analyzovat aktuální úsek
        </button>
      </div>
      {result ? (
        <>
          <p>
            Úsek {time.format(result.startFrame / sampleRate)}–
            {time.format(result.startFrame / sampleRate + duration)} s ·{' '}
            {number.format(result.frameCount)} skutečných vzorků
          </p>
          <WavePlot
            traces={original}
            duration={plotDuration}
            label="Původní úsek nahrávky"
            scale={scale}
          />
          {traces.length ? (
            <>
              <WavePlot
                traces={traces}
                duration={plotDuration}
                label="Vybrané sinusové složky"
                scale={scale}
              />
              <ul className="wave-legend">
                {result.components.map(
                  ({ frequency, amplitude, phase }, index) => (
                    <li key={frequency}>
                      <span style={{ color: WAVE_COLORS[index] }}>●</span>{' '}
                      {number.format(frequency)} Hz · amplituda{' '}
                      {number.format(amplitude)} · fáze{' '}
                      {number.format((phase * 180) / Math.PI)}°
                    </li>
                  ),
                )}
              </ul>
              <WavePlot
                traces={sum}
                duration={plotDuration}
                label="Součet složek · aproximace"
                scale={scale}
              />
            </>
          ) : (
            <p>V tomto úseku nejsou výrazné složky.</p>
          )}
        </>
      ) : (
        <p>Úsek je prázdný, neplatný nebo příliš krátký pro rozklad.</p>
      )}
      <p>
        Uvedené amplitudy jsou odhady po korekci Hannova okna. Součet používá
        původní komplexní koeficienty a aproximuje úsek po oknování. Sousední
        špičky Hannova okna seskupujeme. Krátký úsek omezuje rozlišení a několik
        složek zachytí jen část proměnlivého spektra řeči.
      </p>
    </section>
  );
}
