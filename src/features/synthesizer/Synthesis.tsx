import { useId, useMemo, useState } from 'react';
import type { usePreviewPlayback } from '../analyzer/usePreviewPlayback';
import WavePlot, { WAVE_COLORS } from '../../components/WavePlot';
import {
  createSynthesis,
  synthesizePcm,
  SYNTHESIS_RATE,
  type SineComponent,
} from '../../dsp/synthesis';

const initial: SineComponent[] = [
  { frequency: 220, amplitude: 0.35, phase: 0, enabled: true },
  { frequency: 440, amplitude: 0.25, phase: 0, enabled: true },
];
const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });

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
}: {
  preview: ReturnType<typeof usePreviewPlayback>;
}) {
  const [components, setComponents] = useState(initial);
  const [showOverlay, setShowOverlay] = useState(false);
  const [stacked, setStacked] = useState(false);
  const playing = preview.active === 'synthesis';
  const synthesis = useMemo(() => createSynthesis(components), [components]);
  const plots = useMemo(() => {
    const active = components.flatMap((component, index) =>
      component.enabled && component.amplitude > 0 ? [index] : [],
    );
    const minimum = active.length
      ? Math.min(...active.map((index) => components[index].frequency))
      : 220;
    const frames = Math.round((3 * SYNTHESIS_RATE) / minimum);
    const draw = (sample: (time: number) => number) =>
      Float32Array.from({ length: frames + 1 }, (_, index) =>
        sample(index / SYNTHESIS_RATE),
      );
    let waveIndex = 0;
    return {
      duration: frames / SYNTHESIS_RATE,
      traces: components.flatMap((component, index) => {
        if (!component.enabled) return [];
        return [
          {
            samples:
              component.amplitude > 0
                ? draw(synthesis.waves[waveIndex++])
                : new Float32Array(frames + 1),
            color: WAVE_COLORS[index],
            label: `Sinusoida ${String.fromCharCode(65 + index)} · ${component.frequency} Hz`,
          },
        ];
      }),
      sum: { samples: draw(synthesis.sample), color: '#ffffff', lineWidth: 3 },
    };
  }, [components, synthesis]);

  function change(next: SineComponent[]) {
    preview.stop();
    setComponents(next);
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
      <p className="description">
        Vlastní syntéza používá frekvence, amplitudy a fáze, které nastavíš
        níže. Zkus druhou složku vypnout nebo posunout její fázi.
      </p>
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
        <WavePlot
          traces={showOverlay ? [...plots.traces, plots.sum] : [plots.sum]}
          duration={plots.duration}
          label="Výsledný součet"
          scale={1}
        />
        {showOverlay && (
          <ul className="wave-legend" aria-label="Legenda hlavního grafu">
            <li>
              <span aria-hidden="true" style={{ color: plots.sum.color }}>
                ●
              </span>{' '}
              Výsledný součet
            </li>
            {plots.traces.map(({ label, color }) => (
              <li key={label}>
                <span aria-hidden="true" style={{ color }}>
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
            Graf i zvuk zeslabují všechny složky stejně, aby se součet
            nepřebudil. Společný násobek amplitud je{' '}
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
            <legend style={{ color: WAVE_COLORS[index] }}>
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
                step={0.01}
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
      <p>
        <code>y(t) = A₁ sin(2πf₁t + φ₁) + A₂ sin(2πf₂t + φ₂) + …</code>
      </p>
      <p>
        Sinusoida je pravidelný kmit. Amplituda A určuje jeho velikost,
        frekvence f počet kmitů za sekundu, fáze φ posun kmitu a t čas v
        sekundách. Hodnoty složek se v každém okamžiku sečtou. Fourierova
        analýza hledá tyto složky v hotovém signálu a syntéza z nich skládá nový
        průběh.
      </p>
    </section>
  );
}
