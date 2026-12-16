import LearningNote from '../education/LearningNote';
import { useMemo, useState } from 'react';
import WavePlot, { WAVE_COLORS } from '../../components/WavePlot';
import {
  analysisFrames,
  clampAnalysisStart,
  decompose,
  sumComponents,
} from '../../dsp/decomposition';
import { monoPcm, type PcmSignal } from '../../dsp/pcm';
import Waveform from '../recorder/Waveform';
import type { usePreviewPlayback } from './usePreviewPlayback';

const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const time = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 4 });

export default function Decomposition({
  pcm,
  preview,
}: {
  pcm: PcmSignal;
  preview: ReturnType<typeof usePreviewPlayback>;
}) {
  const [loops, setLoops] = useState({ original: false, sum: false });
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
  function move(frame: number) {
    const next = clampAnalysisStart(frame, frameCount, length);
    if (next === startFrame) return;
    preview.stop();
    setStart(next);
  }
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
  const original =
    result?.original ?? channels[0].subarray(startFrame, startFrame + length);
  const summed = sum ? [{ samples: sum, color: 'plot-neutral' }] : [];
  let peak = 0;
  for (const value of original) peak = Math.max(peak, Math.abs(value));
  // One shared ceiling, independent of which components are checked.
  peak = Math.max(
    peak,
    result?.components.reduce((total, { amplitude }) => total + amplitude, 0) ??
      0,
  );
  const comparisonScale = Math.max(0.05, peak);
  const overlayScale =
    result?.components.reduce(
      (max, { amplitude }) => Math.max(max, amplitude),
      0,
    ) || 1;
  const gain = 1 / Math.max(1, peak);
  const interval = `${time.format(startFrame / sampleRate)}–${time.format((startFrame + length) / sampleRate)} s`;
  const plotDuration = (length - 1) / sampleRate;

  function playbackControls(
    kind: keyof typeof loops,
    samples: Float32Array,
    label: string,
  ) {
    const active = preview.active === kind;
    return (
      <div
        className="recorder-controls preview-controls"
        role="group"
        aria-label={label}
      >
        <button
          type="button"
          onClick={() => {
            if (active) {
              preview.stop();
              return;
            }
            void preview.play(kind, monoPcm(samples, sampleRate), {
              loop: loops[kind],
              gain,
            });
          }}
        >
          {active ? 'Zastavit' : 'Přehrát'}
        </button>
        <label>
          <input
            type="checkbox"
            checked={loops[kind]}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setLoops({ ...loops, [kind]: checked });
              preview.setLoop(kind, checked);
            }}
          />{' '}
          Opakovat
        </label>
      </div>
    );
  }

  return (
    <section className="fourier-section" aria-labelledby="decomposition-title">
      <h2 id="decomposition-title">Fourierův rozklad nahrávky</h2>
      <p>
        Kliknutím do časového grafu přesuň výběr. Obdélník můžeš také přetáhnout
        nebo zaměřit tabulátorem a posouvat šipkami.
      </p>
      <div className="recorder-controls analysis-controls">
        <label>
          Délka úseku{' '}
          <select
            value={durationMs}
            onChange={(event) => {
              const ms = Number(event.currentTarget.value);
              preview.stop();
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
              if (value === 3 || value === 4 || value === 5) {
                preview.stop();
                setLimit(value);
              }
            }}
          >
            <option value={3}>3</option>
            <option value={4}>4</option>
            <option value={5}>5</option>
          </select>
        </label>
      </div>
      <Waveform pcm={pcm} selection={{ start: startFrame, length, move }} />
      <p>
        Vybraný úsek {interval} · {number.format((length / sampleRate) * 1000)}{' '}
        ms · {number.format(length)} vzorků
      </p>
      <p>Původní úsek a součet mají společné měřítko amplitudy.</p>
      <WavePlot
        traces={[{ samples: original, color: 'plot-neutral' }]}
        duration={plotDuration}
        label="Původní úsek nahrávky"
        scale={comparisonScale}
      />
      {playbackControls('original', original, 'Poslech původního úseku')}
      {result ? (
        <>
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
              <p>
                V seznamu vidíš amplitudu příspěvku vybraného FFT binu, tedy
                jedné frekvence ve výpočtu. Může se lišit od amplitudy původního
                tónu. Délka úseku, Hannovo okno a doplnění nul ovlivňují
                velikost tohoto příspěvku. Stejný tón proto může mít při 10, 50
                a 100 ms různou zobrazenou amplitudu, i když se nahrávka nemění.
              </p>
              {stacked && (
                <p>
                  Samostatné grafy mají vlastní rozsahy osy Y. Stejně vysoké
                  vlny mohou mít různé amplitudy.
                </p>
              )}
              {!stacked && (
                <WavePlot
                  traces={traces}
                  duration={plotDuration}
                  label="Překryv sinusových složek"
                  scale={overlayScale}
                />
              )}
              <ul
                className={
                  stacked ? 'wave-legend wave-legend--stacked' : 'wave-legend'
                }
              >
                {result.components.map(
                  ({ frequency, amplitude, phase }, index) => {
                    const amplitudeText =
                      amplitude > 0 && amplitude < 0.01
                        ? '< 0,01'
                        : number.format(amplitude);
                    const description = `${number.format(frequency)} Hz · amplituda ${amplitudeText} · fáze ${number.format((phase * 180) / Math.PI)}°`;
                    return (
                      <li key={frequency}>
                        <label>
                          <input
                            type="checkbox"
                            checked={!off?.includes(frequency)}
                            onChange={(event) => {
                              preview.stop();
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
                            style={{ color: `var(--${WAVE_COLORS[index]})` }}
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
                            compact
                          />
                        )}
                      </li>
                    );
                  },
                )}
              </ul>
            </>
          ) : (
            <p>V tomto úseku nejsou výrazné složky.</p>
          )}
          {sum && (
            <>
              <WavePlot
                traces={summed}
                duration={plotDuration}
                label="Součet složek · aproximace"
                scale={comparisonScale}
              />
              {playbackControls('sum', sum, 'Poslech aproximace')}
            </>
          )}
        </>
      ) : (
        <p>Úsek je prázdný, neplatný nebo příliš krátký pro rozklad.</p>
      )}
      {preview.error && (
        <p role="alert">
          Výřez se nepodařilo přehrát. Zkontroluj zvukový výstup a zkus to
          znovu.
        </p>
      )}
      <LearningNote topic="Fourierův rozklad">
        <p>
          Ve vybraném kousku nahrávky hledáme výrazné sinusové složky. Každá má
          svou frekvenci, amplitudu a fázi. Při zapínání a vypínání složek měníš
          vlny, které se sečtou do výsledného průběhu.
        </p>
        <p>
          Součet je aproximace. Aplikace vybere jen některé výrazné složky. Při
          výpočtu FFT navíc Hannovo okno zeslabí okraje úseku. Schopnost
          rozlišit blízké tóny závisí hlavně na délce skutečného úseku. Obě
          ukázky mají při poslechu stejné nastavení hlasitosti a změkčené hrany.
        </p>
      </LearningNote>
    </section>
  );
}
