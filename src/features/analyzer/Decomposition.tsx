import { useMemo, useState } from 'react';
import WavePlot, { WAVE_COLORS } from '../../components/WavePlot';
import {
  analysisFrames,
  clampAnalysisStart,
  decompose,
  sumComponents,
} from '../../dsp/decomposition';
import type { PcmSignal } from '../../dsp/pcm';
import Waveform from '../recorder/Waveform';

const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const time = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 4 });

export default function Decomposition({ pcm }: { pcm: PcmSignal }) {
  const [durationMs, setDurationMs] = useState(50);
  const [start, setStart] = useState(0);
  const [limit, setLimit] = useState<3 | 4 | 5>(3);
  const [stacked, setStacked] = useState(false);
  const [excluded, setExcluded] = useState<{
    result: ReturnType<typeof decompose>;
    frequencies: number[];
  }>();
  const { channels, sampleRate, frameCount } = pcm;
  const length = analysisFrames(frameCount, sampleRate, durationMs);
  const startFrame = clampAnalysisStart(start, frameCount, length);
  const move = (frame: number) =>
    setStart(clampAnalysisStart(frame, frameCount, length));
  const result = useMemo(
    () => decompose(channels[0], sampleRate, startFrame, length, limit),
    [channels, sampleRate, startFrame, length, limit],
  );
  const off = excluded?.result === result ? excluded?.frequencies : undefined;
  const sum = useMemo(
    () =>
      result &&
      sumComponents(
        length,
        result.components.filter(({ frequency }) => !off?.includes(frequency)),
      ),
    [length, result, off],
  );
  const traces =
    result?.components.map(({ waveform }, index) => ({
      samples: waveform,
      color: WAVE_COLORS[index],
    })) ?? [];
  const original = result
    ? [{ samples: result.original, color: '#b8cbd7' }]
    : [];
  const summed = sum ? [{ samples: sum, color: '#f5cd7a' }] : [];
  // Compare all plots on the same amplitude scale, even when checkboxes change.
  let scale = 0.05;
  for (const { samples } of original) {
    for (const value of samples) scale = Math.max(scale, Math.abs(value));
  }
  scale = Math.max(
    scale,
    result?.components.reduce((total, { amplitude }) => total + amplitude, 0) ??
      0,
  );
  const interval = `${time.format(startFrame / sampleRate)}–${time.format((startFrame + length) / sampleRate)} s`;
  const plotDuration = (length - 1) / sampleRate;

  return (
    <section className="fourier-section" aria-labelledby="decomposition-title">
      <h3 id="decomposition-title">Fourierův rozklad nahrávky</h3>
      <p>
        Kliknutím do časového grafu přesuň výběr. Obdélník můžeš také
        přetáhnout. Pozici lze nastavit i posuvníkem pod grafem.
      </p>
      <div className="recorder-controls analysis-controls">
        <label>
          Délka úseku{' '}
          <select
            value={durationMs}
            onChange={(event) => {
              const ms = Number(event.currentTarget.value);
              const nextLength = analysisFrames(frameCount, sampleRate, ms);
              setStart(
                clampAnalysisStart(
                  startFrame + (length - nextLength) / 2,
                  frameCount,
                  nextLength,
                ),
              );
              setDurationMs(ms);
            }}
          >
            <option value={10}>10 ms</option>
            <option value={50}>50 ms</option>
            <option value={100}>100 ms</option>
          </select>
        </label>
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
      </div>
      <Waveform pcm={pcm} selection={{ start: startFrame, length, move }} />
      <label className="analysis-position">
        Začátek analyzovaného úseku
        <input
          type="range"
          min={0}
          max={frameCount - length}
          step={1}
          value={startFrame}
          disabled={frameCount === length}
          onChange={(event) => move(event.currentTarget.valueAsNumber)}
          aria-valuetext={`${time.format(startFrame / sampleRate)} s`}
        />
      </label>
      <p>
        Vybraný úsek {interval} · {number.format((length / sampleRate) * 1000)}{' '}
        ms · {number.format(length)} vzorků
      </p>
      {result ? (
        <>
          <WavePlot
            traces={original}
            duration={plotDuration}
            label="Původní úsek nahrávky"
            scale={scale}
          />
          {traces.length ? (
            <>
              <label>
                Zobrazení složek{' '}
                <select
                  value={stacked ? 'stacked' : 'overlay'}
                  onChange={(event) =>
                    setStacked(event.currentTarget.value === 'stacked')
                  }
                >
                  <option value="overlay">Překryv</option>
                  <option value="stacked">Rozložené složky</option>
                </select>
              </label>
              <p>
                Zaškrtni složky, které chceš zahrnout do součtu. Fázi měříme od
                začátku úseku vzhledem ke kosinusu.
              </p>
              {!stacked && (
                <WavePlot
                  traces={traces}
                  duration={plotDuration}
                  label="Překryv sinusových složek"
                  scale={scale}
                />
              )}
              <ul
                className={
                  stacked ? 'wave-legend wave-legend--stacked' : 'wave-legend'
                }
              >
                {result.components.map(
                  ({ frequency, amplitude, phase }, index) => {
                    const description = `${number.format(frequency)} Hz · amplituda ${number.format(amplitude)} · fáze ${number.format((phase * 180) / Math.PI)}°`;
                    return (
                      <li key={frequency}>
                        <label>
                          <input
                            type="checkbox"
                            checked={!off?.includes(frequency)}
                            onChange={(event) => {
                              const frequencies = off ?? [];
                              setExcluded({
                                result,
                                frequencies: event.currentTarget.checked
                                  ? frequencies.filter(
                                      (value) => value !== frequency,
                                    )
                                  : [...frequencies, frequency],
                              });
                            }}
                          />{' '}
                          <span
                            aria-hidden="true"
                            style={{ color: WAVE_COLORS[index] }}
                          >
                            ●
                          </span>{' '}
                          {description}
                        </label>
                        {stacked && (
                          <WavePlot
                            traces={[traces[index]]}
                            duration={plotDuration}
                            label={`Průběh ${number.format(frequency)} Hz`}
                            scale={scale}
                            compact
                          />
                        )}
                      </li>
                    );
                  },
                )}
              </ul>
              <WavePlot
                traces={summed}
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
        Graf původního úseku i FFT vycházejí ze stejných vzorků. Hannovo okno
        ztlumí okraje úseku a doplnění nul zahustí frekvenční mřížku. Schopnost
        rozlišit blízké tóny určuje hlavně skutečná délka úseku.
      </p>
      <p>
        Pro součet používáme odhad amplitudy a fáze nejvýše několika
        dominantních složek. Z blízkých špiček Hannova okna vybíráme jednu. Řeč
        se v čase mění a obsahuje více frekvencí. Kvůli konečnému oknu a
        omezenému počtu složek se součet může lišit od původního úseku i při
        zaškrtnutí všech.
      </p>
    </section>
  );
}
