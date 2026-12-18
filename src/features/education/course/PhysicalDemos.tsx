import { useState } from 'react';
import WavePlot, { WAVE_COLORS } from '../../../components/WavePlot';
import {
  beatEnvelope,
  createSynthesis,
  SYNTHESIS_RATE,
  synthesizePcm,
  type SineComponent,
} from '../../../dsp/synthesis';
import { monoPcm } from '../../../dsp/pcm';
import { wavePresets } from '../wavePresets';
import { createWave, MEDIA, type Medium } from '../physics/waveModel';
import WavelengthComparison from '../physics/WavelengthComparison';
import { WaveExperiment } from './Experiments';
import {
  Listen,
  Practice,
  readable,
  Slider,
  useCoursePlayback,
} from './DemoControls';

export interface DemoProps {
  active: boolean;
  practice?: string;
  solved: boolean;
  onSolved: () => void;
}

export function travelMilliseconds(medium: Medium) {
  const { speed } = MEDIA[medium];
  return speed === null ? null : 10000 / speed;
}

export function PropagationDemo(
  props: DemoProps & {
    mode: 'travel' | 'materials' | 'vacuum' | 'propagation' | 'tracking';
  },
) {
  const [medium, choose] = useState<Medium>('air');
  const vacuum = props.mode === 'vacuum';
  const compared =
    props.mode === 'travel' || props.mode === 'materials' || vacuum;
  const time = travelMilliseconds(medium);
  return (
    <>
      {compared && (
        <>
          <label className="course-medium">
            Prostředí{' '}
            <select
              value={medium}
              onChange={(event) => choose(event.currentTarget.value as Medium)}
            >
              {Object.entries(MEDIA).map(([id, material]) => (
                <option key={id} value={id}>
                  {material.label}
                </option>
              ))}
            </select>
          </label>
          <dl className="course-readout">
            <div>
              <dt>Rychlost poruchy</dt>
              <dd>
                {MEDIA[medium].speed === null
                  ? 'Mechanický zvuk se nešíří'
                  : `≈ ${readable(MEDIA[medium].speed)} m/s`}
              </dd>
            </div>
            <div>
              <dt>Doba na dráze 10 m</dt>
              <dd>
                {time === null ? 'Bez přenosu' : `≈ ${readable(time)} ms`}
              </dd>
            </div>
          </dl>
          <ul
            className="course-travel"
            aria-label="Časy na společné dráze 10 metrů"
          >
            {(['air', 'water', 'steel'] as const).map((id) => (
              <li key={id} data-selected={id === medium}>
                <span>{MEDIA[id].label}</span>
                <meter
                  min={0}
                  max={30}
                  value={travelMilliseconds(id)!}
                  aria-label={`Doba na deset metrů v prostředí ${MEDIA[id].label}`}
                />
                <span>{readable(travelMilliseconds(id)!)} ms</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {props.mode !== 'travel' && (
        <WaveExperiment
          active={props.active}
          mode={props.mode === 'propagation' ? 'compression' : 'tracking'}
          selectedMedium={medium}
          solved={false}
          onSolved={props.onSolved}
          onPredict={() => {}}
        />
      )}
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint={
          vacuum
            ? 'Najdi prostředí, u kterého model neuvádí rychlost ani dobu průchodu.'
            : 'Srovnej stejné metry podle doby průchodu. Sloupec s kratším časem znamená rychlejší přenos.'
        }
        evaluate={() => {
          const passed = vacuum
            ? time === null
            : time ===
              Math.min(
                ...(['air', 'water', 'steel'] as const).map((id) =>
                  travelMilliseconds(id)!,
                ),
              );
          return {
            passed,
            text: passed
              ? vacuum
                ? 'Ve vakuu nemá mechanický zvuk prostředí.'
                : 'Ocel má v tomto modelu nejkratší dobu průchodu 10 m.'
              : 'Zkontroluj vypočtený čas a zda prostředí vůbec přenáší poruchu.',
          };
        }}
      />
    </>
  );
}

const tone = (frequency: number, amplitude = 0.35): SineComponent => ({
  frequency,
  amplitude,
  phase: 0,
  enabled: true,
});
const samplesAt = (duration: number, fn: (time: number) => number) =>
  Float32Array.from({ length: 2048 }, (_, i) => fn((i * duration) / 2048));

export function ToneDemo(
  props: DemoProps & { mode: 'tone' | 'level' | 'length' },
) {
  const [frequency, setFrequency] = useState(200);
  const [level, setLevel] = useState(35);
  const playback = useCoursePlayback(props.active);
  const signal = createSynthesis([tone(frequency, level / 100)]);
  const length = props.mode === 'length';
  return (
    <>
      {length ? (
        <WavelengthComparison wave={createWave('air', frequency, level)} />
      ) : (
        <WavePlot
          traces={[
            { samples: samplesAt(0.02, signal.signal), color: WAVE_COLORS[0] },
          ]}
          scale={1}
          duration={0.02}
          label="Časový průběh · relativní amplituda"
        />
      )}
      <div className="course-controls">
        <Slider
          label="Frekvence"
          unit="Hz"
          min={100}
          max={500}
          step={25}
          value={frequency}
          change={(hz) => {
            playback.stop();
            setFrequency(hz);
          }}
        />
        {props.mode === 'level' && (
          <Slider
            label="Relativní amplituda"
            unit="%"
            min={0}
            max={75}
            value={level}
            change={(value) => {
              playback.stop();
              setLevel(value);
            }}
          />
        )}
      </div>
      {!length && (
        <>
          <p>
            Perioda {readable(1000 / frequency)} ms ·{' '}
            {readable(0.02 * frequency)} kmitů za 20 ms
          </p>
          <Listen
            playback={playback}
            entries={[
              {
                kind: 'synthesis',
                label: 'Přehrát tón',
                pcm: () => synthesizePcm(signal),
              },
            ]}
          />
        </>
      )}
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint="Při dvojnásobné frekvenci se za stejný čas vejde dvakrát tolik kmitů."
        evaluate={() => {
          const passed =
            props.mode === 'level'
              ? frequency === 200 && level > 35
              : frequency === 400;
          return {
            passed,
            text: passed
              ? 'Hodnoty odpovídají zadání. Porovnej původní a aktuální údaje.'
              : 'Zkontroluj skutečné nastavení frekvence a amplitudy.',
          };
        }}
      />
    </>
  );
}

const synthesisPresets = {
  constructive: 'constructive-interference',
  destructive: 'destructive-interference',
  beats: 'beats',
  pure: 'pure-tone',
  harmonics: 'harmonics',
  square: 'square-wave-approximation',
  envelope: 'pure-tone',
} as const;

export function SineDemo(
  props: DemoProps & { mode: keyof typeof synthesisPresets },
) {
  const { mode } = props;
  const preset = wavePresets.find(({ id }) => id === synthesisPresets[mode])!;
  const [components, setComponents] = useState<SineComponent[]>(() =>
    preset.components.map((v, i) => ({
      ...v,
      enabled: mode === 'harmonics' || mode === 'square' ? i === 0 : true,
      ...(i === 1 && mode === 'constructive' ? { phase: 90 } : {}),
      ...(i === 1 && mode === 'destructive' ? { amplitude: 0.2 } : {}),
      ...(i === 1 && mode === 'beats' ? { frequency: 442 } : {}),
    })),
  );
  const [slow, setSlow] = useState(false);
  const playback = useCoursePlayback(props.active);
  const synthesis = createSynthesis(components);
  const beat = beatEnvelope(components);
  const envelope = (time: number, slowly: boolean) =>
    Math.max(0, Math.min(time / (slowly ? 0.35 : 0.035), 1)) *
    Math.exp(-time / (slowly ? 0.58 : 0.24));
  function update(index: number, patch: Partial<SineComponent>) {
    playback.stop();
    setComponents((values) =>
      values.map((value, i) => (i === index ? { ...value, ...patch } : value)),
    );
  }
  const short = mode !== 'beats' && mode !== 'envelope';
  const duration = short ? 0.02 : 1;
  const traces =
    mode === 'envelope'
      ? [false, true].map((speed, i) => ({
          samples: samplesAt(1, (t) => envelope(t, speed) * 0.4),
          color: WAVE_COLORS[i],
        }))
      : [
          ...(short && components.length === 2
            ? components.map((component, i) => ({
                samples: samplesAt(
                  duration,
                  createSynthesis([component]).signal,
                ),
                color: WAVE_COLORS[i],
              }))
            : []),
          {
            samples: samplesAt(duration, synthesis.signal),
            color: 'plot-neutral',
            frequencyHz: Math.max(...components.map((c) => c.frequency)),
          },
          ...(beat
            ? [-1, 1].map((sign) => ({
                samples: samplesAt(duration, (t) => sign * beat.amplitude(t)),
                color: WAVE_COLORS[0],
              }))
            : []),
        ];
  const peak = Math.max(
    ...samplesAt(duration, (t) => Math.abs(synthesis.signal(t))),
  );
  return (
    <>
      <WavePlot
        traces={traces}
        duration={duration}
        scale={1}
        label={
          mode === 'envelope'
            ? 'Obálky · modrá rychlý náběh, druhá pomalý'
            : 'Součet · světlá nebo tmavá neutrální čára'
        }
      />
      {short && components.length === 2 && (
        <p>
          Modrá je první složka, jantarová druhá. Špička součtu ≈{' '}
          {readable(peak, 3)}.
        </p>
      )}
      {mode === 'beats' && (
        <p>
          {beat
            ? `Obálka · ${beat.frequency} rázů za sekundu`
            : 'Frekvence jsou stejné, rázy nevznikají.'}
        </p>
      )}
      <div className="course-controls">
        {(mode === 'constructive' || mode === 'destructive') && (
          <>
            <Slider
              label="Amplituda první složky"
              unit="%"
              min={5}
              max={50}
              step={5}
              value={components[0].amplitude * 100}
              change={(v) => update(0, { amplitude: v / 100 })}
            />
            <Slider
              label="Amplituda druhé složky"
              unit="%"
              min={5}
              max={50}
              step={5}
              value={components[1].amplitude * 100}
              change={(v) => update(1, { amplitude: v / 100 })}
            />
            <Slider
              label="Relativní fáze"
              unit="°"
              min={0}
              max={360}
              step={15}
              value={components[1].phase}
              change={(v) => update(1, { phase: v })}
            />
          </>
        )}
        {mode === 'beats' && (
          <Slider
            label="Frekvence druhé složky"
            unit="Hz"
            min={440}
            max={454}
            value={components[1].frequency}
            change={(v) => update(1, { frequency: v })}
          />
        )}
        {(mode === 'harmonics' || mode === 'square') &&
          components.map((c, i) => (
            <label key={c.frequency}>
              <input
                type="checkbox"
                checked={c.enabled}
                onChange={(event) =>
                  update(i, { enabled: event.currentTarget.checked })
                }
              />{' '}
              {c.frequency} Hz · amplituda {readable(c.amplitude, 3)}
            </label>
          ))}
        {mode === 'envelope' && (
          <label>
            <input
              type="checkbox"
              checked={slow}
              onChange={(event) => {
                playback.stop();
                setSlow(event.currentTarget.checked);
              }}
            />{' '}
            Poslechnout pomalý náběh
          </label>
        )}
      </div>
      <Listen
        playback={playback}
        entries={[
          {
            kind: 'synthesis',
            label: 'Přehrát ukázku',
            pcm: () => {
              if (mode !== 'envelope') return synthesizePcm(synthesis);
              return monoPcm(
                Float32Array.from({ length: SYNTHESIS_RATE }, (_, i) => {
                  const time = i / SYNTHESIS_RATE;
                  return (
                    synthesis.sample(time) *
                    envelope(time, slow) *
                    Math.min(1, (1 - time) * 50)
                  );
                }),
                SYNTHESIS_RATE,
                'synthesis',
              );
            },
          },
        ]}
      />
      <p className="course-key">
        Při poslechu se úroveň bezpečně omezí. Grafy zobrazují matematický
        model.
      </p>
      <Practice
        title={props.practice}
        solved={props.solved}
        onSolved={props.onSolved}
        hint={
          mode === 'beats'
            ? 'Od 440 Hz odpočítej rozdíl čtyř hertzů.'
            : 'Zkontroluj skutečné hodnoty složek a tvar jejich součtu.'
        }
        evaluate={() => {
          const passed =
            mode === 'beats'
              ? beat?.frequency === 4
              : mode === 'harmonics'
                ? components.map(({ enabled }) => enabled).join(',') ===
                  'true,true,true,false'
                : mode === 'constructive'
                  ? components[0].amplitude === components[1].amplitude &&
                    components[1].phase % 360 === 0
                  : peak < 0.00001;
          return {
            passed,
            text: passed
              ? 'Nastavení i vypočtený výsledek odpovídají zadání.'
              : 'Porovnej amplitudy, fázi a zapnuté složky s podmínkami úkolu.',
          };
        }}
      />
    </>
  );
}
