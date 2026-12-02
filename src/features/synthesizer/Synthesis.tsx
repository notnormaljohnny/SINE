import { useEffect, useMemo, useRef, useState } from 'react';
import { playPcm } from '../../audio/playback';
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

export default function Synthesis() {
  const [components, setComponents] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const operation = useRef<AbortController | null>(null);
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
    return {
      duration: frames / SYNTHESIS_RATE,
      traces: synthesis.waves.map((sample, index) => ({
        samples: draw(sample),
        color: WAVE_COLORS[active[index]],
      })),
      sum: [{ samples: draw(synthesis.sample), color: '#ffffff' }],
    };
  }, [components, synthesis]);

  useEffect(() => () => operation.current?.abort(), []);

  function stop() {
    operation.current?.abort();
    operation.current = null;
    setPlaying(false);
  }

  function change(next: SineComponent[]) {
    stop();
    setMessage('');
    setComponents(next);
  }

  function update(index: number, patch: Partial<SineComponent>) {
    change(
      components.map((component, i) =>
        i === index ? { ...component, ...patch } : component,
      ),
    );
  }

  async function play() {
    if (operation.current || !synthesis.waves.length) return;
    const controller = new AbortController();
    operation.current = controller;
    setPlaying(true);
    setMessage('');
    try {
      await playPcm(
        synthesizePcm(synthesis),
        controller.signal,
        () => 0,
        () => {},
      );
    } catch {
      if (!controller.signal.aborted) setMessage('Zvuk se nepodařilo přehrát.');
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setPlaying(false);
      }
    }
  }

  return (
    <section
      className="recorder synthesis"
      id="synthesis"
      aria-labelledby="synthesis-title"
    >
      <h2 id="synthesis-title">Skládání vln</h2>
      <p className="description">
        Vlastní syntéza používá frekvence, amplitudy a fáze, které nastavíš
        níže. Zkus druhou složku vypnout nebo posunout její fázi.
      </p>
      <div className="recorder-controls">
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
        <button
          type="button"
          disabled={components.length <= 2}
          onClick={() => change(components.slice(0, -1))}
        >
          Odebrat poslední složku
        </button>
        <button
          type="button"
          disabled={!playing && !synthesis.waves.length}
          onClick={playing ? stop : play}
        >
          {playing ? 'Zastavit syntézu' : 'Přehrát syntézu'}
        </button>
      </div>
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
            <label>
              Frekvence {component.frequency} Hz
              <input
                type="range"
                min={20}
                max={2000}
                step={1}
                value={component.frequency}
                onChange={(event) =>
                  update(index, {
                    frequency: event.currentTarget.valueAsNumber,
                  })
                }
              />
            </label>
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
          </fieldset>
        ))}
      </div>
      {message && (
        <p className="recorder-error" role="alert">
          {message}
        </p>
      )}
      <WavePlot
        traces={plots.traces}
        duration={plots.duration}
        label="Jednotlivé sinusoidy"
      />
      <WavePlot
        traces={plots.sum}
        duration={plots.duration}
        label="Výsledný součet"
      />
      <p>
        Graf i zvuk používají stejné společné měřítko ×
        {number.format(synthesis.scale)}. Při velkém součtu amplitud zmenší
        všechny složky stejným poměrem. Zvuk trvá 2,5 s s krátkým náběhem a
        dozněním.
      </p>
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
