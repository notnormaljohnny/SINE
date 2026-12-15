import { useRef, useState, type PointerEvent } from 'react';
import {
  BANDS,
  bandLimits,
  eqGain,
  EQ_FILTERS,
  EQ_LIMIT,
  EQ_MIN_DB,
  EQ_PRESETS,
  setBand,
  type Band,
  type EqSettings,
} from '../../dsp/equalizer';
import { frequencyAt, frequencyRatio } from '../analyzer/spectrumScale';

export const EQ_TRACE = '#623b88';
export const FILTERED_TRACE = '#a23526';
export const EQ_TICKS = [12, 0, -12, -24];

export function gainRatio(db: number) {
  return Math.max(0, Math.min(1, (EQ_LIMIT - db) / (EQ_LIMIT - EQ_MIN_DB)));
}

export function gainAt(ratio: number) {
  return eqGain(EQ_LIMIT - (EQ_LIMIT - EQ_MIN_DB) * ratio);
}

export function EqualizerPoints({
  settings,
  change,
  rate,
  maxHz,
}: {
  settings: EqSettings;
  change: (next: EqSettings) => void;
  rate: number;
  maxHz: number;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; band: Band; x: number; y: number } | null>(
    null,
  );

  function move(event: PointerEvent<HTMLButtonElement>, band: Band) {
    const active = drag.current;
    const rect = plot.current?.getBoundingClientRect();
    if (
      !active ||
      active.id !== event.pointerId ||
      active.band !== band ||
      !rect?.width ||
      !rect.height
    )
      return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const next = setBand(
      settings,
      band,
      { hz: frequencyAt(x - active.x, maxHz), on: true },
      rate,
    );
    if (band === 1) next.gain = gainAt(y - active.y);
    if (
      next.bands[band].hz !== settings.bands[band].hz ||
      next.gain !== settings.gain
    )
      change(next);
  }

  return (
    <div className="eq-points" ref={plot}>
      {BANDS.map((band) => {
        const { min, max } = bandLimits(band, rate);
        if (max < min) return null;
        const { on } = settings.bands[band];
        const hz = Math.min(max, settings.bands[band].hz);
        const gain = band === 1 ? settings.gain : -3.01;
        const x = frequencyRatio(hz, maxHz);
        const y = gainRatio(gain);
        const { name, color } = EQ_FILTERS[band];
        return (
          <button
            key={band}
            type="button"
            className="eq-point"
            style={{ left: `${100 * x}%`, top: `${100 * y}%`, color }}
            aria-label={`${name}, ${hz} Hz${band === 1 ? `, ${gain} dB` : ''}`}
            aria-describedby="eq-keyboard-help"
            aria-pressed={on}
            onPointerDown={(event) => {
              if (drag.current || event.button !== 0 || !event.isPrimary)
                return;
              const bounds = plot.current?.getBoundingClientRect();
              if (!bounds?.width || !bounds.height) return;
              event.currentTarget.focus({ preventScroll: true });
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                id: event.pointerId,
                band,
                x: (event.clientX - bounds.left) / bounds.width - x,
                y: (event.clientY - bounds.top) / bounds.height - y,
              };
            }}
            onPointerMove={(event) => move(event, band)}
            onPointerUp={(event) => {
              if (drag.current?.id === event.pointerId) {
                move(event, band);
                drag.current = null;
              }
            }}
            onPointerCancel={(event) => {
              if (drag.current?.id === event.pointerId) drag.current = null;
            }}
            onLostPointerCapture={(event) => {
              if (drag.current?.id === event.pointerId) drag.current = null;
            }}
            onClick={(event) => {
              // Native keyboard activation toggles; a pointer uses the
              // checkbox below or activates the filter by moving the point.
              if (event.detail === 0)
                change(setBand(settings, band, { on: !on }, rate));
            }}
            onKeyDown={(event) => {
              const horizontal =
                event.key === 'ArrowLeft' || event.key === 'ArrowRight';
              const vertical =
                event.key === 'ArrowUp' || event.key === 'ArrowDown';
              if (!horizontal && !(vertical && band === 1)) return;
              event.preventDefault();
              const direction =
                event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
              const step = Math.max(
                1,
                Math.round(hz * (event.shiftKey ? 0.1 : 0.02)),
              );
              const next = setBand(
                settings,
                band,
                { hz: horizontal ? hz + direction * step : hz, on: true },
                rate,
              );
              if (vertical)
                next.gain = eqGain(gain + direction * (event.shiftKey ? 3 : 1));
              change(next);
            }}
          >
            {band + 1}
          </button>
        );
      })}
    </div>
  );
}

function NumberControl({
  name,
  value,
  min,
  max,
  step = 1,
  change,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <input
      type="number"
      aria-label={name}
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onChange={(event) => {
        const input = event.currentTarget;
        setDraft(input.value);
        if (input.validity.valid && Number.isFinite(input.valueAsNumber))
          change(input.valueAsNumber);
      }}
      onBlur={(event) => {
        const next = event.currentTarget.valueAsNumber;
        setDraft(undefined);
        if (Number.isFinite(next) && next !== value) change(next);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

export function EqualizerControls({
  settings,
  change,
  rate,
}: {
  settings: EqSettings;
  change: (next: EqSettings) => void;
  rate: number;
}) {
  const preset = EQ_PRESETS.findIndex(
    ({ settings: saved }) =>
      saved.gain === settings.gain &&
      BANDS.every(
        (band) =>
          saved.bands[band].on === settings.bands[band].on &&
          saved.bands[band].hz === settings.bands[band].hz,
      ),
  );
  return (
    <>
      <div className="recorder-controls analysis-controls">
        <label>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(event) =>
              change({ ...settings, enabled: event.currentTarget.checked })
            }
          />{' '}
          Zapnout ekvalizér
        </label>
        <label>
          Předvolba{' '}
          <select
            aria-label="Předvolba ekvalizéru"
            value={preset}
            onChange={(event) =>
              change(EQ_PRESETS[Number(event.currentTarget.value)].settings)
            }
          >
            {preset < 0 && (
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
        <button type="button" onClick={() => change(EQ_PRESETS[0].settings)}>
          Obnovit původní zvuk
        </button>
      </div>
      {settings.enabled && (
        <>
          <p id="eq-keyboard-help">
            Pohybuj body v grafu. Šipky vlevo a vpravo mění frekvenci, u
            prostředního bodu šipky nahoru a dolů mění zesílení. Mezerník zapíná
            nebo vypíná filtr.
          </p>
          <div className="eq-settings">
            {BANDS.map((band) => {
              const { min, max } = bandLimits(band, rate);
              const { name } = EQ_FILTERS[band];
              if (max < min)
                return <p key={band}>{name} je mimo rozsah záznamu.</p>;
              const { hz, on } = settings.bands[band];
              return (
                <fieldset key={band}>
                  <legend>
                    {band + 1}. {name}
                  </legend>
                  <label>
                    <input
                      type="checkbox"
                      checked={on}
                      aria-label={`${name} zapnutý`}
                      onChange={(event) =>
                        change(
                          setBand(
                            settings,
                            band,
                            { on: event.currentTarget.checked },
                            rate,
                          ),
                        )
                      }
                    />{' '}
                    Zapnuto
                  </label>
                  <label>
                    {' '}
                    Frekvence (Hz){' '}
                    <NumberControl
                      name={`${name} v Hz`}
                      min={min}
                      max={max}
                      value={Math.min(max, hz)}
                      change={(value) =>
                        change(setBand(settings, band, { hz: value }, rate))
                      }
                    />
                  </label>
                  {band === 1 && (
                    <label>
                      {' '}
                      Zesílení (dB){' '}
                      <NumberControl
                        name="Zesílení středů v dB"
                        min={-EQ_LIMIT}
                        max={EQ_LIMIT}
                        step={0.1}
                        value={settings.gain}
                        change={(value) =>
                          change({ ...settings, gain: eqGain(value) })
                        }
                      />
                    </label>
                  )}
                </fieldset>
              );
            })}
          </div>
          <p>
            Mezní frekvence určuje, kde filtr začíná výrazněji tlumit. Horní
            propust ubírá basy, dolní propust ubírá výšky a prostřední filtr
            mění oblast kolem zvolené frekvence. Fialová křivka ukazuje jejich
            společný účinek. Předvolby jsou zjednodušené ukázky.
          </p>
        </>
      )}
    </>
  );
}
