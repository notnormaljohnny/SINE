import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import {
  analysisFrames,
  decompose,
  sumComponents,
} from '../../../dsp/decomposition';
import {
  DEFAULT_EQ,
  EQ_PRESETS,
  eqCoefficients,
  filterWindow,
  peakAmplitude,
  responseDb,
  setBand,
  type Band,
} from '../../../dsp/equalizer';
import { monoPcm, type PcmSignal } from '../../../dsp/pcm';
import { analyzeSpectrum } from '../../../dsp/spectrum';
import { createSynthesis, synthesizePcm } from '../../../dsp/synthesis';
import WavePlot, { WAVE_COLORS } from '../../../components/WavePlot';
import Waveform from '../../recorder/Waveform';
import { useRecorder } from '../../recorder/useRecorder';
import type { RecordingStorage } from '../../../storage/recordings';
import {
  Listen,
  Practice,
  readable,
  Slider,
  useCoursePlayback,
} from './DemoControls';
import type { DemoProps } from './PhysicalDemos';

const TAU = 2 * Math.PI;
const testFrequencies = [220, 1000, 4000] as const;
const synth = createSynthesis(
  testFrequencies.map((frequency, index) => ({
    frequency,
    amplitude: [0.27, 0.16, 0.12][index],
    phase: 0,
    enabled: true,
  })),
);
let modelSignal: PcmSignal | undefined;
function exampleSignal() {
  return (modelSignal ??= synthesizePcm(synth));
}
const temporaryRecording: RecordingStorage = {
  async load() {
    return undefined;
  },
  async save() {
    /* Recording is owned by the mounted lesson step. */
  },
  async remove() {
    /* No persistent storage is used. */
  },
};

export function aliasFrequency(hz: number, sampling: number) {
  const residue = hz % sampling;
  return Math.min(residue, sampling - residue);
}

export function quantizeSample(sample: number, levels: number) {
  const steps = (levels - 1) / 2;
  return Math.round(sample * steps) / steps;
}

export function SamplingDemo(props: DemoProps & { quantize: boolean }) {
  const [hz, setHz] = useState(7);
  const [rate, setRate] = useState(24);
  const [levels, setLevels] = useState(5);
  const sample = (t: number) => 0.87 * Math.sin(TAU * hz * t + 0.31);
  const y = (v: number) => 105 - v * 78;
  const x = (t: number) => 44 + t * 560;
  const folded = aliasFrequency(hz, rate);
  const alias = hz > rate / 2;
  const signedAlias = hz - Math.round(hz / rate) * rate;
  const line = Array.from(
    { length: 501 },
    (_, i) => `${i ? 'L' : 'M'}${x(i / 500)} ${y(sample(i / 500))}`,
  ).join(' ');
  return (
    <>
      <figure className="course-figure">
        <svg
          viewBox="0 0 640 215"
          role="img"
          aria-label="Časový průběh a pravidelně odebrané vzorky"
        >
          <path className="course-axis" d="M44 105H604" />
          <path className="course-trace" d={line} />
          {alias && !props.quantize && (
            <path
              className="course-vector"
              strokeDasharray="5 4"
              d={Array.from(
                { length: 501 },
                (_, i) =>
                  `${i ? 'L' : 'M'}${x(i / 500)} ${y(0.87 * Math.sin(TAU * signedAlias * (i / 500) + 0.31))}`,
              ).join(' ')}
            />
          )}
          {props.quantize &&
            Array.from({ length: levels }, (_, i) => (
              <line
                key={i}
                className="course-ghost"
                x1="44"
                x2="604"
                y1={y(-1 + (2 * i) / (levels - 1))}
                y2={y(-1 + (2 * i) / (levels - 1))}
              />
            ))}
          {Array.from({ length: rate + 1 }, (_, i) => {
            const value = sample(i / rate);
            const quantized = quantizeSample(value, levels);
            return (
              <g key={i}>
                <circle
                  className="course-anchor"
                  cx={x(i / rate)}
                  cy={y(value)}
                  r="3"
                />
                {props.quantize && (
                  <>
                    <line
                      className="course-vector"
                      x1={x(i / rate)}
                      x2={x(i / rate)}
                      y1={y(value)}
                      y2={y(quantized)}
                    />
                    <rect
                      className="course-point"
                      x={x(i / rate) - 2}
                      y={y(quantized) - 2}
                      width="4"
                      height="4"
                    />
                  </>
                )}
              </g>
            );
          })}
          <text x="44" y="207">
            0 ms
          </text>
          <text x="604" y="207" textAnchor="end">
            1000 ms
          </text>
        </svg>
        <figcaption>
          {props.quantize
            ? 'Tečky označují původní hodnoty. Čtverečky ukazují zaokrouhlení.'
            : alias
              ? 'Přerušovaná křivka je jiný sinus procházející stejnými vzorky. Plná křivka je původní signál.'
              : 'Tečky označují vzorky. Modrá čára ukazuje původní sinus a není rekonstrukcí.'}
        </figcaption>
      </figure>
      <div className="course-controls">
        <Slider
          label="Frekvence modelového signálu"
          unit="Hz"
          min={1}
          max={14}
          value={hz}
          change={setHz}
        />
        <Slider
          label="Modelová vzorkovací frekvence"
          unit="Hz"
          min={4}
          max={40}
          value={rate}
          change={setRate}
        />
        {props.quantize && (
          <Slider
            label="Počet úrovní"
            unit=""
            min={3}
            max={17}
            step={2}
            value={levels}
            change={setLevels}
          />
        )}
      </div>
      <p>
        Nyquistova frekvence {readable(rate / 2)} Hz.{' '}
        {alias
          ? `Vzorky odpovídají také zdánlivé frekvenci ${readable(folded)} Hz s vhodnou fází.`
          : hz === rate / 2
            ? 'Na hranici může podle fáze část informace zmizet.'
            : 'Modelový sinus leží pod polovinou vzorkovací frekvence.'}
      </p>
      {props.quantize && (
        <p>
          První vzorek {readable(sample(0), 3)} →{' '}
          {readable(quantizeSample(sample(0), levels), 3)} relativní amplitudy.
        </p>
      )}
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint="Sniž vzorkovací frekvenci pod dvojnásobek frekvence sinusu."
        evaluate={() => ({
          passed: alias,
          text: alias
            ? `Překročení hranice vytvořilo alias ${folded} Hz.`
            : 'Sinus zatím nepřekračuje Nyquistovu frekvenci.',
        })}
      />
    </>
  );
}

type Series = { label: string; color: string; values: readonly number[] };
function FrequencyPlot({
  title,
  series,
  limit,
  lo,
  hi,
  unit,
}: {
  title: string;
  series: Series[];
  limit: number;
  lo: number;
  hi: number;
  unit: string;
}) {
  const x = (i: number, length: number) =>
    58 + (i / Math.max(1, length - 1)) * 542;
  const y = (value: number) =>
    16 + ((hi - Math.min(hi, Math.max(lo, value))) / (hi - lo)) * 145;
  return (
    <figure className="course-figure">
      <svg viewBox="0 0 640 195" role="img" aria-label={title}>
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <path className="course-axis" d={`M58 ${y(v)}H600`} />
            <text x="49" y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {series.map(({ label, color, values }, index) => (
          <path
            key={label}
            fill="none"
            stroke={`var(--${color})`}
            strokeWidth={2}
            strokeDasharray={index ? '5 3' : undefined}
            vectorEffect="non-scaling-stroke"
            d={values
              .map((v, i) => `${i ? 'L' : 'M'}${x(i, values.length)} ${y(v)}`)
              .join(' ')}
          />
        ))}
        <text x="58" y="185">
          0 Hz
        </text>
        <text x="600" y="185" textAnchor="end">
          {readable(limit, 0)} Hz
        </text>
      </svg>
      <figcaption>
        {title} ({unit})
        {series.length > 1 ? ' · první křivka plná, druhá přerušovaná' : ''}
      </figcaption>
    </figure>
  );
}

function spectrumData(pcm: PcmSignal) {
  const info = analyzeSpectrum(pcm.channels[0], pcm.sampleRate);
  if (!info) return { limit: 0, values: [], peak: 0, peakDb: -90, binWidth: 0 };
  const last = Math.min(
    info.amplitudes.length - 1,
    Math.floor(6000 / info.binWidth),
  );
  const values = Array.from(
    info.amplitudes.slice(0, last + 1),
    (v) => 20 * Math.log10(Math.max(v, 1e-8)),
  );
  let strongest = 0;
  // Read the dominant peak over the full FFT, not just its plotted band.
  for (let bin = 1; bin < info.amplitudes.length; bin++)
    if (info.amplitudes[bin] > info.amplitudes[strongest]) strongest = bin;
  return {
    limit: last * info.binWidth,
    values,
    peak: strongest * info.binWidth,
    binWidth: info.binWidth,
    peakDb: 20 * Math.log10(Math.max(info.amplitudes[strongest], 1e-8)),
  };
}

function useTeachingSignal(active: boolean) {
  const recorder = useRecorder(temporaryRecording);
  const [useOwn, setUseOwn] = useState(true);
  const discard = useEffectEvent(() => recorder.removeRecording());
  useEffect(() => {
    if (!active) discard();
  }, [active]);
  const captured = 'pcm' in recorder.state ? recorder.state.pcm : undefined;
  const busy = [
    'requesting-permission',
    'initializing',
    'recording',
    'processing',
  ].includes(recorder.state.status);
  return {
    recorder,
    captured,
    busy,
    useOwn,
    setUseOwn,
    pcm: captured && useOwn ? captured : exampleSignal(),
  };
}

function Capture({
  signal,
  stopPlayback,
}: {
  signal: ReturnType<typeof useTeachingSignal>;
  stopPlayback: () => void;
}) {
  const { recorder, captured, busy } = signal;
  const status = recorder.state.status;
  return (
    <section className="course-capture" aria-label="Výukový záznamník">
      <p>
        Výuková nahrávka je dočasná a trvá nejvýše 10 sekund. Připravený signál
        se třemi tóny je dostupný i bez mikrofonu.
      </p>
      <div className="recorder-controls">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            stopPlayback();
            signal.setUseOwn(true);
            void recorder.record();
          }}
        >
          Nahrát ukázku
        </button>
        {status === 'recording' && (
          <button type="button" onClick={recorder.stopRecording}>
            Ukončit nahrávání
          </button>
        )}
        {busy && (
          <button type="button" onClick={recorder.reset}>
            Zrušit nahrávání
          </button>
        )}
        {captured && (
          <label>
            <input
              type="checkbox"
              checked={signal.useOwn}
              onChange={(event) => {
                stopPlayback();
                signal.setUseOwn(event.currentTarget.checked);
              }}
            />{' '}
            Použít vlastní ukázku
          </label>
        )}
      </div>
      {busy && (
        <p role="status">
          {status === 'recording'
            ? 'Probíhá výukové nahrávání.'
            : status === 'processing'
              ? 'Zpracovávám ukázku.'
              : 'Čekám na mikrofon.'}
        </p>
      )}
      {recorder.state.status === 'error' && (
        <p role="alert">
          Mikrofon se nepodařilo použít. Syntetická ukázka je dostupná.
        </p>
      )}
    </section>
  );
}

export function RecordingDemo(props: DemoProps) {
  const signal = useTeachingSignal(props.active);
  const playback = useCoursePlayback(props.active);
  const [shown, showSpectrum] = useState(false);
  const [reading, setReading] = useState('');
  const spectrum = useMemo(() => spectrumData(signal.pcm), [signal.pcm]);
  return (
    <>
      <Capture signal={signal} stopPlayback={playback.stop} />
      <Waveform pcm={signal.pcm} />
      <p>
        {signal.pcm === signal.captured
          ? 'Vlastní ukázka'
          : 'Syntetická ukázka'}{' '}
        · vzorkování {readable(signal.pcm.sampleRate, 0)} Hz
      </p>
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => showSpectrum(!shown)}
      >
        {shown ? 'Skrýt spektrum' : 'Zobrazit spektrum'}
      </button>
      {shown && (
        <>
          <FrequencyPlot
            title="Spektrum analyzovaného úseku"
            unit="dBFS"
            lo={-90}
            hi={0}
            limit={spectrum.limit}
            series={[
              {
                label: 'Signál',
                color: WAVE_COLORS[0],
                values: spectrum.values,
              },
            ]}
          />
          <p>
            {spectrum.peakDb > -80
              ? `Dominantní složka ≈ ${readable(spectrum.peak)} Hz · ${readable(spectrum.peakDb, 1)} dBFS`
              : 'V úseku není výrazná složka.'}
          </p>
        </>
      )}
      <Listen
        playback={playback}
        disabled={signal.busy}
        entries={[
          { kind: 'original', label: 'Přehrát ukázku', pcm: () => signal.pcm },
        ]}
      />
      {props.practice && shown && (
        <label className="course-medium">
          Odečtená frekvence (Hz)
          <input
            type="number"
            min={0}
            max={signal.pcm.sampleRate / 2}
            step="any"
            value={reading}
            onChange={(event) => setReading(event.currentTarget.value)}
          />
        </label>
      )}
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint="Zobraz spektrum a opiš přibližnou frekvenci dominantní složky. Pro tichou nahrávku použij syntetickou ukázku."
        evaluate={() => {
          const measurable = shown && spectrum.peakDb > -80;
          const estimate = reading === '' ? NaN : Number(reading);
          const passed =
            measurable &&
            estimate >= 0 &&
            estimate <= signal.pcm.sampleRate / 2 &&
            Math.abs(estimate - spectrum.peak) <= spectrum.binWidth;
          return {
            passed,
            text: passed
              ? `Nejsilnější vypočtený FFT bin leží poblíž ${readable(spectrum.peak)} Hz.`
              : measurable
                ? 'Odečti frekvenci dominantní složky v Hz. Číslo v dBFS označuje její úroveň.'
                : 'Pro kontrolu zobraz spektrum signálu s výraznou složkou.',
          };
        }}
      />
    </>
  );
}

export function FourierDemo(
  props: DemoProps & { mode: 'known' | 'components' | 'reconstruction' },
) {
  const signal = useTeachingSignal(props.active);
  const playback = useCoursePlayback(props.active);
  const [windowMs, setWindow] = useState(50);
  const [shown, setShown] = useState(false);
  const [omitted, omit] = useState<number[]>([]);
  const { pcm } = signal;
  const spectrum = useMemo(() => spectrumData(pcm), [pcm]);
  const analysis = useMemo(() => {
    const length = analysisFrames(pcm.frameCount, pcm.sampleRate, windowMs);
    return decompose(
      pcm.channels[0],
      pcm.sampleRate,
      Math.floor((pcm.frameCount - length) / 2),
      length,
      5,
    );
  }, [windowMs, pcm]);
  const rebuild = props.mode === 'reconstruction';
  const scale = analysis
    ? Math.max(
        0.001,
        peakAmplitude(analysis.original),
        analysis.components.reduce((sum, c) => sum + c.amplitude, 0),
      )
    : 1;
  const included =
    analysis?.components.filter((_, i) => !omitted.includes(i)) ?? [];
  const sum = analysis && sumComponents(analysis.original.length, included);
  return (
    <>
      {props.mode === 'known' ? (
        <>
          <WavePlot
            traces={[
              {
                samples: pcm.channels[0].subarray(9600, 10560),
                color: WAVE_COLORS[0],
              },
            ]}
            scale={1}
            duration={0.02}
            label="Součet složek 220, 1 000 a 4 000 Hz"
          />
          <button
            type="button"
            aria-expanded={shown}
            onClick={() => setShown(!shown)}
          >
            {shown ? 'Skrýt spektrum' : 'Zobrazit spektrum'}
          </button>
          {shown && (
            <FrequencyPlot
              title="Skutečné FFT spektrum"
              unit="dBFS"
              lo={-90}
              hi={0}
              limit={spectrum.limit}
              series={[
                {
                  label: 'Součet',
                  color: WAVE_COLORS[0],
                  values: spectrum.values,
                },
              ]}
            />
          )}
        </>
      ) : (
        <>
          {rebuild && !props.practice && (
            <Capture
              signal={signal}
              stopPlayback={() => {
                playback.stop();
                omit([]);
              }}
            />
          )}
          <div className="course-controls">
            <label>
              Analyzovaný úsek{' '}
              <select
                value={windowMs}
                onChange={(event) => {
                  setWindow(Number(event.currentTarget.value));
                  omit([]);
                  playback.stop();
                }}
              >
                <option value="10">10 ms</option>
                <option value="50">50 ms</option>
                <option value="100">100 ms</option>
              </select>
            </label>
          </div>
          {analysis && (
            <>
              <WavePlot
                traces={[{ samples: analysis.original, color: WAVE_COLORS[0] }]}
                scale={scale}
                duration={analysis.original.length / pcm.sampleRate}
                label="Původní úsek"
              />
              <ul className="course-components">
                {analysis.components.map((c, i) => (
                  <li key={i}>
                    <label>
                      {rebuild && (
                        <input
                          type="checkbox"
                          checked={!omitted.includes(i)}
                          onChange={(event) => {
                            playback.stop();
                            omit(
                              event.currentTarget.checked
                                ? omitted.filter((v) => v !== i)
                                : [...omitted, i],
                            );
                          }}
                        />
                      )}{' '}
                      {readable(c.frequency)} Hz · amplituda{' '}
                      {readable(c.amplitude, 4)} · fáze{' '}
                      {readable((c.phase * 180) / Math.PI, 1)}°
                    </label>
                  </li>
                ))}
              </ul>
              {!analysis.components.length && (
                <p>V analyzovaném úseku se nenašla výrazná složka.</p>
              )}
              {sum && rebuild && (
                <>
                  <WavePlot
                    traces={[{ samples: sum, color: WAVE_COLORS[2] }]}
                    scale={scale}
                    duration={sum.length / pcm.sampleRate}
                    label="Aproximace z vybraných složek"
                  />
                  <Listen
                    playback={playback}
                    disabled={signal.busy}
                    entries={[
                      {
                        kind: 'original',
                        label: 'Přehrát původní úsek',
                        pcm: () =>
                          monoPcm(
                            analysis.original,
                            pcm.sampleRate,
                            'synthesis',
                          ),
                      },
                      {
                        kind: 'sum',
                        label: 'Přehrát aproximaci',
                        pcm: () => monoPcm(sum, pcm.sampleRate, 'synthesis'),
                      },
                    ]}
                  />
                </>
              )}
            </>
          )}
          <p className="course-key">
            Rozklad používá Hannovo okno. Přehrávání aproximace obsahuje jen
            vybraný krátký úsek.
          </p>
        </>
      )}
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint="Složky jsou seřazené podle síly spektrálního vrcholu. Nech zapnutý první řádek."
        evaluate={() => {
          const passed =
            included.length === 1 &&
            included[0] === analysis?.components[0] &&
            sum !== null &&
            peakAmplitude(sum) > 0;
          return {
            passed,
            text: passed
              ? 'Součet nyní tvoří jediná skutečně vypočtená složka.'
              : 'Zkontroluj, která složka je nejsilnější a kolik jich v součtu zůstalo.',
          };
        }}
      />
    </>
  );
}

const eqModes = { lowshelf: 0, peaking: 1, highshelf: 2, effects: 2 } as const;

export function EqualizationDemo(
  props: DemoProps & { mode: keyof typeof eqModes },
) {
  const band: Band = eqModes[props.mode];
  const [preset, setPreset] = useState(0);
  const [gain, setGain] = useState(0);
  const [frequency, setFrequency] = useState([350, 1000, 1800][band]);
  const playback = useCoursePlayback(props.active);
  const pcm = exampleSignal();
  const settings =
    props.mode === 'effects' && preset >= 0
      ? EQ_PRESETS[preset].settings
      : setBand(
          { ...DEFAULT_EQ, enabled: true },
          band,
          { on: gain !== 0, hz: frequency, gain },
          pcm.sampleRate,
        );
  const filters = eqCoefficients(settings, pcm.sampleRate);
  const response = (hz: number) => responseDb(filters, hz, pcm.sampleRate);
  const before = useMemo(() => spectrumData(pcm), [pcm]);
  const modified = useMemo(() => {
    const output = new Float32Array(pcm.frameCount);
    filterWindow(
      pcm.channels[0],
      0,
      output,
      settings,
      pcm.sampleRate,
      peakAmplitude(pcm.channels[0]),
    );
    return monoPcm(output, pcm.sampleRate, 'synthesis');
  }, [gain, frequency, preset, band, props.mode, pcm]);
  const after = useMemo(() => spectrumData(modified), [modified]);
  return (
    <>
      <div className="course-controls">
        {props.mode === 'effects' && (
          <label>
            Předvolba{' '}
            <select
              value={preset}
              onChange={(event) => {
                playback.stop();
                setPreset(Number(event.currentTarget.value));
              }}
            >
              {EQ_PRESETS.map(({ name }, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
              <option value={-1}>Vlastní</option>
            </select>
          </label>
        )}
        {(props.mode !== 'effects' || preset < 0) && (
          <>
            <Slider
              label="Frekvence filtru"
              unit="Hz"
              min={100}
              max={4500}
              step={50}
              value={frequency}
              change={(v) => {
                playback.stop();
                setFrequency(v);
              }}
            />
            <Slider
              label="Zesílení pásma"
              unit="dB"
              min={-36}
              max={12}
              value={gain}
              change={(v) => {
                playback.stop();
                setGain(v);
              }}
            />
          </>
        )}
      </div>
      <FrequencyPlot
        title="Účinek filtru bez započtení ochrany výstupu"
        unit="dB"
        lo={-48}
        hi={16}
        limit={6000}
        series={[
          {
            label: 'Charakteristika',
            color: WAVE_COLORS[1],
            values: Array.from({ length: 241 }, (_, i) => response(i * 25)),
          },
        ]}
      />
      <FrequencyPlot
        title="Původní a upravené spektrum"
        unit="dBFS"
        lo={-90}
        hi={0}
        limit={before.limit}
        series={[
          { label: 'Původní', color: WAVE_COLORS[0], values: before.values },
          { label: 'Upravené', color: WAVE_COLORS[2], values: after.values },
        ]}
      />
      <p>
        Účinek na tónech{' '}
        {testFrequencies
          .map((hz) => `${hz} Hz → ${readable(response(hz), 1)} dB`)
          .join(' · ')}
      </p>
      <Listen
        playback={playback}
        entries={[
          { kind: 'original', label: 'Přehrát původní', pcm: () => pcm },
          { kind: 'sum', label: 'Přehrát upravený', pcm: () => modified },
        ]}
      />
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint="Odečti skutečnou odezvu na dvou frekvencích. Nastavené zesílení se v přechodové oblasti nemusí plně projevit."
        evaluate={() => {
          const passed =
            band === 2
              ? response(4000) <= response(220) - 6 && response(4000) < -6
              : response(1000) >= response(220) + 3;
          return {
            passed,
            text: passed
              ? 'Vypočtená charakteristika splňuje podmínku. Porovnej také obě spektra.'
              : 'Změň zesílení nebo frekvenci a znovu porovnej skutečnou odezvu.',
          };
        }}
      />
    </>
  );
}
