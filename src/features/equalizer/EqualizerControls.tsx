import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  BANDS,
  bandLimits,
  EQ_FILTERS,
  EQ_LIMIT,
  EQ_MIN_DB,
  EQ_PRESETS,
  setBand,
  type Band,
  type EqSettings,
} from '../../dsp/equalizer';
import { frequencyAt, frequencyRatio } from '../analyzer/spectrumScale';

export const EQ_TRACE = 'data-2';
export const FILTERED_TRACE = 'data-filtered';
export const EQ_TICKS = [12, 0, -12, -24, -36, EQ_MIN_DB];

export function gainRatio(db: number) {
  return Math.max(0, Math.min(1, (EQ_LIMIT - db) / (EQ_LIMIT - EQ_MIN_DB)));
}

export function gainAt(ratio: number) {
  return EQ_LIMIT - (EQ_LIMIT - EQ_MIN_DB) * Math.max(0, Math.min(1, ratio));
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

  const picker = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [overlap, setOverlap] = useState<{ bands: Band[]; trigger: Band }>();
  const [front, setFront] = useState<Band>();

  useEffect(() => {
    if (!overlap) return;
    picker.current?.querySelector('button')?.focus({ preventScroll: true });
    function dismiss(event: globalThis.PointerEvent) {
      if (event.target instanceof Node && !plot.current?.contains(event.target))
        setOverlap(undefined);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [overlap]);

  function finish(
    event: PointerEvent<HTMLButtonElement>,
    band: Band,
    commit = false,
  ) {
    if (drag.current?.id !== event.pointerId) return;
    if (commit) move(event, band);
    drag.current = null;
    setFront(undefined);
  }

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
      {
        hz: frequencyAt(x - active.x, maxHz),
        gain: gainAt(y - active.y),
        on: true,
      },
      rate,
    );
    if (
      next.bands[band].hz !== settings.bands[band].hz ||
      next.bands[band].gain !== settings.bands[band].gain
    )
      change(next);
  }

  return (
    <div className="eq-points" ref={plot}>
      {BANDS.map((band) => {
        const { min, max } = bandLimits(band, rate);
        if (max < min) return null;
        const { on, gain } = settings.bands[band];
        const hz = Math.min(max, settings.bands[band].hz);
        const x = frequencyRatio(hz, maxHz);
        const y = gainRatio(gain);
        const { name } = EQ_FILTERS[band];
        const color = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)'][band];
        return (
          <button
            key={band}
            type="button"
            ref={(button) => {
              buttons.current[band] = button;
            }}
            data-eq-band={band}
            className={band === front ? 'eq-point eq-point--front' : 'eq-point'}
            style={{ left: `${100 * x}%`, top: `${100 * y}%`, color }}
            aria-label={`${name}, ${hz} Hz, ${gain} dB`}
            aria-describedby="eq-keyboard-help"
            aria-pressed={on}
            onPointerDown={(event) => {
              if (drag.current || event.button !== 0 || !event.isPrimary)
                return;
              const bounds = plot.current?.getBoundingClientRect();
              if (!bounds?.width || !bounds.height) return;
              event.preventDefault();
              const hits = document.elementsFromPoint?.(
                event.clientX,
                event.clientY,
              );
              const bands = BANDS.filter((candidate) =>
                hits?.some((element) => element === buttons.current[candidate]),
              );
              if (bands.length > 1 && band !== front) {
                setFront(undefined);
                setOverlap({ bands, trigger: band });
                return;
              }
              setOverlap(undefined);
              event.currentTarget.focus({ preventScroll: true });
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                id: event.pointerId,
                band,
                x: (event.clientX - bounds.left) / bounds.width - x,
                y: (event.clientY - bounds.top) / bounds.height - y,
              };
            }}
            onPointerMove={(event) => move(event, band)}
            onPointerUp={(event) => finish(event, band, true)}
            onPointerCancel={(event) => finish(event, band)}
            onLostPointerCapture={(event) => finish(event, band)}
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
              if (!horizontal && !vertical) return;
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
                {
                  hz: horizontal ? hz + direction * step : hz,
                  gain: vertical
                    ? gain + direction * (event.shiftKey ? 3 : 1)
                    : gain,
                  on: true,
                },
                rate,
              );
              change(next);
            }}
          >
            {band + 1}
          </button>
        );
      })}
      {overlap && (
        <div
          ref={picker}
          className="eq-overlap-picker"
          role="group"
          aria-label="Výběr překrývajícího se pásma"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            setOverlap(undefined);
            buttons.current[overlap.trigger]?.focus({ preventScroll: true });
          }}
          onBlur={(event) => {
            if (
              event.relatedTarget &&
              !event.currentTarget.contains(event.relatedTarget)
            )
              setOverlap(undefined);
          }}
        >
          {overlap.bands.map((band) => (
            <button
              type="button"
              key={band}
              onClick={() => {
                setFront(band);
                setOverlap(undefined);
                buttons.current[band]?.focus({ preventScroll: true });
              }}
            >
              {EQ_FILTERS[band].name}
            </button>
          ))}
        </div>
      )}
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

export function EqualizerPresetControls({
  preset,
  enabled,
  toggle,
  choose,
}: {
  preset: number | null;
  enabled: boolean;
  toggle: (enabled: boolean) => void;
  choose: (index: number) => void;
}) {
  return (
    <div className="recorder-controls analysis-controls">
      <label>
        Zvuková předvolba{' '}
        <select
          aria-label="Předvolba ekvalizéru"
          value={preset ?? -1}
          onChange={(event) => choose(Number(event.currentTarget.value))}
        >
          {EQ_PRESETS.map(({ name }, index) => (
            <option key={name} value={index}>
              {name}
            </option>
          ))}
          <option value={-1} disabled>
            Vlastní
          </option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => toggle(event.currentTarget.checked)}
        />{' '}
        Zapnout ekvalizér
      </label>
      <button type="button" onClick={() => choose(0)}>
        Obnovit původní zvuk
      </button>
    </div>
  );
}

export function EqualizerBandControls({
  settings,
  change,
  rate,
}: {
  settings: EqSettings;
  change: (next: EqSettings) => void;
  rate: number;
}) {
  if (!settings.enabled) return null;
  return (
    <>
      <p id="eq-keyboard-help">
        Pohybuj body v grafu. Šipky vlevo a vpravo mění frekvenci, šipky nahoru
        a dolů mění zesílení. Mezerník zapíná nebo vypíná filtr. Když se body
        překrývají, klepnutím vyber pásmo a potom bod přetáhni.
      </p>
      <div className="eq-settings">
        {BANDS.map((band) => {
          const { min, max } = bandLimits(band, rate);
          const { name } = EQ_FILTERS[band];
          if (max < min)
            return <p key={band}>{name} je mimo rozsah záznamu.</p>;
          const { hz, on, gain } = settings.bands[band];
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
              <label>
                {' '}
                Zesílení (dB){' '}
                <NumberControl
                  name={`${name} zesílení v dB`}
                  min={EQ_MIN_DB}
                  max={EQ_LIMIT}
                  step={0.1}
                  value={gain}
                  change={(value) =>
                    change(setBand(settings, band, { gain: value }, rate))
                  }
                />
              </label>
            </fieldset>
          );
        })}
      </div>
      <p>
        Basy mění oblast pod zvolenou frekvencí a výšky oblast nad ní. Středy
        mění oblast kolem zvolené frekvence. Velký útlum krajních pásem ponechá
        převážně zvuk z druhé strany přechodu. Předvolby jsou výukové ilustrace.
      </p>
    </>
  );
}
