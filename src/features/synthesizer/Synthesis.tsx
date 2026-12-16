import { useId, useMemo, useState } from 'react';
import type { usePreviewPlayback } from '../analyzer/usePreviewPlayback';
import type { WavePresetId } from '../education/lessonCatalog';
import LearningNote from '../education/LearningNote';
import { wavePresets } from '../education/wavePresets';
import WavePlot, { WAVE_COLORS } from '../../components/WavePlot';
import {
  beatEnvelope,
  createSynthesis,
  synthesizePcm,
  SYNTHESIS_RATE,
  type SineComponent,
} from '../../dsp/synthesis';

const initial: SineComponent[] = [
  { frequency: 220, amplitude: 0.35, phase: 0, enabled: true },
  { frequency: 440, amplitude: 0.25, phase: 0, enabled: true },
];
const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 4 });

const MIN_FREQUENCY = 20;
const MAX_FREQUENCY = 2000;

function FrequencyControl({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const rangeDescription = useId();
  return (
    <div className="frequency-controls">
      <label>
        Frekvence (Hz)
        <input
          type="number"
          min={MIN_FREQUENCY}
          max={MAX_FREQUENCY}
          step={1}
          value={draft ?? value}
          aria-invalid={draft !== undefined}
          aria-describedby={rangeDescription}
          onChange={(event) => {
            const input = event.currentTarget;
            if (input.validity.valid && Number.isInteger(input.valueAsNumber)) {
              setDraft(undefined);
              onChange(input.valueAsNumber);
            } else {
              setDraft(input.value);
            }
          }}
          onBlur={() => setDraft(undefined)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === 'Escape')
              setDraft(undefined);
          }}
        />
      </label>
      <input
        type="range"
        min={MIN_FREQUENCY}
        max={MAX_FREQUENCY}
        step={1}
        value={value}
        aria-label="Posuvník frekvence"
        aria-valuetext={`${value} Hz`}
        onChange={(event) => {
          setDraft(undefined);
          onChange(event.currentTarget.valueAsNumber);
        }}
      />
      <small id={rangeDescription}>
        {draft === undefined
          ? '20–2000 Hz'
          : 'Zadej celé číslo od 20 do 2000 Hz.'}
      </small>
    </div>
  );
}

export default function Synthesis({
  preview,
  initialPreset,
}: {
  initialPreset?: WavePresetId;
  preview: ReturnType<typeof usePreviewPlayback>;
}) {
  const selectedPreset = wavePresets.find(({ id }) => id === initialPreset);
  const [components, setComponents] = useState<SineComponent[]>(
    () =>
      selectedPreset?.components.map((component) => ({ ...component })) ??
      initial,
  );
  const [showOverlay, setShowOverlay] = useState(false);
  const [stacked, setStacked] = useState(false);
  const [presetId, setPresetId] = useState<string>(initialPreset ?? '');
  const [timeView, setTimeView] = useState<'short' | 'long'>(
    selectedPreset?.timeView ?? 'short',
  );
  const preset = wavePresets.find(({ id }) => id === presetId);
  const beats = useMemo(() => beatEnvelope(components), [components]);
  const showEnvelope = timeView === 'long' && beats !== null;
  const playing = preview.active === 'synthesis';
  const synthesis = useMemo(() => createSynthesis(components), [components]);
  const plots = useMemo(() => {
    const active = components.flatMap((component, index) =>
      component.enabled && component.amplitude > 0 ? [index] : [],
    );
    const frequencies = active.map((index) => components[index].frequency);
    const minimum = frequencies.length ? Math.min(...frequencies) : 220;
    const maximum = Math.max(0, ...frequencies);
    const frames =
      timeView === 'long'
        ? SYNTHESIS_RATE
        : Math.round((3 * SYNTHESIS_RATE) / minimum);
    const draw = (sample: (time: number) => number) =>
      Float32Array.from({ length: frames + 1 }, (_, index) =>
        sample(index / SYNTHESIS_RATE),
      );
    let waveIndex = 0;
    return {
      duration: frames / SYNTHESIS_RATE,
      scale: Math.max(
        1,
        active.reduce((sum, index) => sum + components[index].amplitude, 0),
      ),
      traces: components.flatMap((component, index) => {
        if (!component.enabled) return [];
        return [
          {
            samples:
              component.amplitude > 0
                ? draw(synthesis.waves[waveIndex++])
                : new Float32Array(frames + 1),
            frequencyHz: component.amplitude > 0 ? component.frequency : 0,
            color: WAVE_COLORS[index],
            label: `Sinusoida ${String.fromCharCode(65 + index)} · ${component.frequency} Hz`,
          },
        ];
      }),
      result: showEnvelope
        ? [
            {
              samples: draw(beats.amplitude),
              color: 'plot-neutral',
              lineWidth: 3,
            },
            {
              samples: draw((time) => -beats.amplitude(time)),
              color: 'plot-neutral',
              lineWidth: 3,
            },
          ]
        : [
            {
              samples: draw(synthesis.signal),
              color: 'plot-neutral',
              lineWidth: 3,
              frequencyHz: maximum,
            },
          ],
    };
  }, [components, synthesis, beats, showEnvelope, timeView]);

  function choosePreset(id: string) {
    const next = wavePresets.find((candidate) => candidate.id === id);
    if (!next) return;
    preview.stop();
    setComponents(next.components.map((component) => ({ ...component })));
    setPresetId(next.id);
    setTimeView(next.timeView);
  }

  function change(next: SineComponent[]) {
    preview.stop();
    setComponents(next);
    setPresetId('');
  }

  function update(index: number, patch: Partial<SineComponent>) {
    change(
      components.map((component, i) =>
        i === index ? { ...component, ...patch } : component,
      ),
    );
  }

  return (
    <section className="recorder synthesis" aria-labelledby="synthesis-title">
      <h2 id="synthesis-title">Skládání vln</h2>
      <label>
        Výuková předvolba{' '}
        <select
          value={presetId}
          onChange={(event) => choosePreset(event.currentTarget.value)}
        >
          <option value="" disabled>
            Vlastní nastavení
          </option>
          {wavePresets.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {preset && (
        <div className="wave-experiment">
          <h3>{preset.title}</h3>
          <p>{preset.explanation}</p>
          <p>
            <strong>Vyzkoušej.</strong> {preset.experiment}
          </p>
        </div>
      )}
      <LearningNote topic="Skládání vln">
        <p>
          Sinusoida je pravidelný kmit. Frekvence říká, kolikrát za sekundu kmit
          proběhne. Amplituda určuje jeho velikost a fáze posouvá, kde kmit
          začíná.
        </p>
        <p>
          V každém okamžiku sečteme hodnoty zapnutých vln. Tomu říkáme
          superpozice. Zkus předvolby interference a sleduj, kdy se vlny zesílí
          a kdy se vyruší.
        </p>
      </LearningNote>
      <div className="synthesis-result">
        <label>
          Hlavní graf{' '}
          <select
            value={showOverlay ? 'overlay' : 'sum'}
            onChange={(event) =>
              setShowOverlay(event.currentTarget.value === 'overlay')
            }
          >
            <option value="sum">Výsledná vlna</option>
            <option value="overlay">Výsledná vlna + složky</option>
          </select>
        </label>
        <label>
          Časový pohled{' '}
          <select
            value={timeView}
            onChange={(event) =>
              setTimeView(
                event.currentTarget.value === 'long' ? 'long' : 'short',
              )
            }
          >
            <option value="short">Krátký · tři periody nejnižšího tónu</option>
            <option value="long">Dlouhý · jedna sekunda</option>
          </select>
        </label>
        <WavePlot
          traces={
            showOverlay ? [...plots.traces, ...plots.result] : plots.result
          }
          duration={plots.duration}
          label={showEnvelope ? 'Obálka výsledného součtu' : 'Výsledný součet'}
          scale={plots.scale}
        />
        {beats && <p>Frekvence rázů · {beats.frequency} za sekundu.</p>}
        {showEnvelope && (
          <p>
            Horní a dolní křivka vyznačují velikost kmitání. Jednotlivé kmity
            součtu uvidíš v krátkém pohledu.
          </p>
        )}
        {timeView === 'long' && (!showEnvelope || showOverlay) && (
          <p>
            Husté kmity se zobrazují jako rozsah od nejnižší po nejvyšší hodnotu
            v každém sloupci grafu.
          </p>
        )}
        {showOverlay && (
          <ul className="wave-legend" aria-label="Legenda hlavního grafu">
            <li>
              <span
                aria-hidden="true"
                style={{ color: `var(--${plots.result[0].color})` }}
              >
                ●
              </span>{' '}
              {showEnvelope ? 'Obálka výsledného součtu' : 'Výsledný součet'}
            </li>
            {plots.traces.map(({ label, color }) => (
              <li key={label}>
                <span aria-hidden="true" style={{ color: `var(--${color})` }}>
                  ●
                </span>{' '}
                {label}
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          disabled={!playing && !synthesis.waves.length}
          onClick={() =>
            playing
              ? preview.stop()
              : void preview.play('synthesis', synthesizePcm(synthesis))
          }
        >
          {playing ? 'Zastavit syntézu' : 'Přehrát syntézu'}
        </button>
        {preview.error && (
          <p className="recorder-error" role="alert">
            Zvuk se nepodařilo přehrát.
          </p>
        )}
        <p>Ukázka trvá 2,5 s s krátkým náběhem a dozněním.</p>
        {synthesis.scale < 1 && (
          <p>
            Při poslechu se společným násobkem omezí přebuzení. Graf ukazuje
            matematický součet. Násobek pro poslech je{' '}
            {number.format(synthesis.scale)}.
          </p>
        )}
      </div>
      <h3>Nastavení sinusoid</h3>
      <button
        type="button"
        disabled={components.length >= 5}
        onClick={() =>
          change([
            ...components,
            { frequency: 660, amplitude: 0.2, phase: 0, enabled: true },
          ])
        }
      >
        Přidat složku
      </button>
      <div className="sine-controls">
        {components.map((component, index) => (
          <fieldset key={index}>
            <legend style={{ color: `var(--${WAVE_COLORS[index]})` }}>
              Sinusoida {String.fromCharCode(65 + index)}
            </legend>
            <label>
              <input
                type="checkbox"
                checked={component.enabled}
                onChange={(event) =>
                  update(index, { enabled: event.currentTarget.checked })
                }
              />{' '}
              Zapnutá
            </label>
            <FrequencyControl
              value={component.frequency}
              onChange={(frequency) => {
                if (frequency !== component.frequency)
                  update(index, { frequency });
              }}
            />
            <label>
              Amplituda {number.format(component.amplitude)}
              <input
                type="range"
                min={0}
                max={1}
                step="any"
                value={component.amplitude}
                onChange={(event) =>
                  update(index, {
                    amplitude: event.currentTarget.valueAsNumber,
                  })
                }
              />
            </label>
            <label>
              Fáze {component.phase}°
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={component.phase}
                onChange={(event) =>
                  update(index, { phase: event.currentTarget.valueAsNumber })
                }
              />
            </label>
            <button
              type="button"
              disabled={components.length === 1}
              onClick={() => change(components.filter((_, i) => i !== index))}
              aria-label={`Odebrat sinusoidu ${String.fromCharCode(65 + index)}`}
            >
              Odebrat
            </button>
          </fieldset>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={stacked}
          onChange={(event) => setStacked(event.currentTarget.checked)}
        />{' '}
        Zobrazit samostatné grafy složek
      </label>
      {stacked &&
        plots.traces.map((trace) => (
          <WavePlot
            key={trace.label}
            traces={[trace]}
            duration={plots.duration}
            label={trace.label}
            compact
          />
        ))}
    </section>
  );
}
