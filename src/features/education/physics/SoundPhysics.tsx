import LearningNote from '../LearningNote';
import { useEffect, useRef, useState } from 'react';
import { drawParticles, drawSignal, waveRenderLayout } from './drawWave';
import {
  advancePhase,
  clampProbe,
  createWave,
  DEFAULT_HZ,
  MAX_HZ,
  MEDIA,
  MIN_HZ,
  sampleWave,
  waveView,
  type Medium,
} from './waveModel';

const initial = {
  medium: 'air' as Medium,
  frequency: DEFAULT_HZ,
  amplitude: 65,
  fixed: null as number | null,
  vacuumExtent: (3 * MEDIA.air.speed) / DEFAULT_HZ,
  probe: 1,
};
const number = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 4 });

export default function SoundPhysics({ active }: { active: boolean }) {
  const [settings, setSettings] = useState(initial);
  const [running, setRunning] = useState(
    () => !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [frequencyDraft, setFrequencyDraft] = useState<string>();
  const [slowdown, setSlowdown] = useState(1000);
  const [highlight, setHighlight] = useState(true);
  const [phaseDegrees, setPhaseDegrees] = useState(0);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const phase = useRef(0);
  const particleCanvas = useRef<HTMLCanvasElement>(null);
  const spaceCanvas = useRef<HTMLCanvasElement>(null);
  const timeCanvas = useRef<HTMLCanvasElement>(null);

  const { medium, frequency, amplitude, fixed, vacuumExtent } = settings;
  const wave = createWave(medium, frequency, amplitude);
  const { extent, waveCount } = waveView(wave, fixed, vacuumExtent);
  const { particleColumns, spatialCurve } = waveRenderLayout(
    waveCount,
    canvasWidth,
  );
  const probe = settings.probe;
  const vacuum = medium === 'vacuum';
  const quantity = medium === 'steel' ? 'relativní komprese' : 'relativní tlak';
  const probeName = medium === 'air' ? 'virtuální mikrofon' : 'virtuální sonda';
  const frequencyId = 'physics-frequency';

  function update(patch: Partial<typeof initial>) {
    setSettings((current) => {
      const next = { ...current, ...patch };
      const wave = createWave(next.medium, next.frequency, next.amplitude);
      const view = waveView(wave, next.fixed, next.vacuumExtent);
      return { ...next, probe: clampProbe(next.probe, view.extent) };
    });
  }

  function reset() {
    phase.current = 0;
    setPhaseDegrees(0);
    setFrequencyDraft(undefined);
    setSettings({ ...initial });
    setSlowdown(1000);
    setHighlight(true);
    setRunning(
      !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    );
  }

  useEffect(() => {
    const particles = particleCanvas.current;
    const space = spaceCanvas.current;
    const timePlot = timeCanvas.current;
    if (!active || !particles) return;

    const wave = createWave(medium, frequency, amplitude);
    let frame: number | undefined;
    let last: number | undefined;

    const draw = () => {
      if (particles.clientWidth !== canvasWidth) return;
      const time = phase.current * wave.period;
      drawParticles(
        particles,
        wave,
        extent,
        particleColumns,
        probe,
        time,
        highlight,
      );
      if (space)
        drawSignal(
          space,
          (ratio) => sampleWave(wave, ratio * extent, time)!.compression,
          extent,
          probe / extent,
          false,
          wave.wavelength ?? undefined,
        );
      if (timePlot) {
        const windowSeconds = 3 * wave.period;
        drawSignal(
          timePlot,
          (ratio) =>
            sampleWave(wave, probe, time + (ratio - 1) * windowSeconds)!
              .compression,
          windowSeconds * 1000,
          1,
          true,
        );
      }
    };

    function tick(timestamp: number) {
      if (last !== undefined)
        phase.current = advancePhase(
          phase.current,
          Math.min(50, timestamp - last),
          wave.hz,
          slowdown,
        );
      last = timestamp;
      draw();
      frame = requestAnimationFrame(tick);
    }

    function syncVisibility() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      last = undefined;
      if (document.hidden) return;
      draw();
      if (running) frame = requestAnimationFrame(tick);
    }

    const resize = () => {
      const width = particles.clientWidth;
      if (width !== canvasWidth) setCanvasWidth(width);
      else if (!document.hidden) draw();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(particles);
    if (space) observer.observe(space);
    if (timePlot) observer.observe(timePlot);
    document.addEventListener('visibilitychange', syncVisibility);
    setCanvasWidth(particles.clientWidth);
    syncVisibility();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [
    active,
    medium,
    frequency,
    amplitude,
    probe,
    extent,
    canvasWidth,
    particleColumns,
    spatialCurve,
    running,
    slowdown,
    highlight,
    phaseDegrees,
  ]);

  return (
    <section className="recorder physics" aria-labelledby="physics-title">
      <h2 id="physics-title">Fyzika zvuku</h2>
      <h3>Jak se šíří zvuk</h3>
      <p>
        Když se membrána pohybuje tam a zpět, rozechvívá částice kolem sebe.
        Částice kmitají kolem svých míst ve směru šíření. Rozruch se šíří dál, i
        když jednotlivé částice zůstávají poblíž svých původních míst.
      </p>
      <LearningNote topic="Šíření zvuku">
        <p>
          Pozastav animaci a sleduj jednu hnědou částici. S posunem fáze
          střídavě míjí vyznačenou rovnovážnou polohu. Pak posuň sondu a
          porovnej zelené značky. Prostorový graf ukazuje místa ve stejném
          okamžiku a časový graf ukazuje změnu v místě sondy.
        </p>
      </LearningNote>
      <div className="physics-controls">
        <label>
          Prostředí
          <select
            value={medium}
            onChange={(event) => {
              const next = event.currentTarget.value as Medium;
              update({
                medium: next,
                vacuumExtent: next === 'vacuum' ? extent : vacuumExtent,
              });
            }}
          >
            {Object.entries(MEDIA).map(([id, material]) => (
              <option key={id} value={id}>
                {material.label}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={frequencyId}>
          Frekvence (Hz)
          <input
            id={frequencyId}
            type="range"
            min={MIN_HZ}
            max={MAX_HZ}
            value={frequency}
            onChange={(event) => {
              setFrequencyDraft(undefined);
              update({ frequency: event.currentTarget.valueAsNumber });
            }}
          />
        </label>
        <label>
          Přesná frekvence (Hz)
          <input
            type="number"
            min={MIN_HZ}
            max={MAX_HZ}
            value={frequencyDraft ?? frequency}
            onChange={(event) => {
              const input = event.currentTarget;
              setFrequencyDraft(input.value);
              if (input.validity.valid && Number.isFinite(input.valueAsNumber))
                update({ frequency: input.valueAsNumber });
            }}
            onBlur={(event) => {
              const value = event.currentTarget.valueAsNumber;
              if (Number.isFinite(value))
                update({
                  frequency: createWave(medium, Math.round(value), amplitude)
                    .hz,
                });
              setFrequencyDraft(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
          />
        </label>
        <label>
          Relativní amplituda ({amplitude} %)
          <input
            type="range"
            min={0}
            max={100}
            value={amplitude}
            onChange={(event) =>
              update({ amplitude: event.currentTarget.valueAsNumber })
            }
          />
        </label>
        <label>
          Prostorové měřítko
          <select
            value={fixed === null ? 'auto' : 'fixed'}
            onChange={(event) =>
              update({
                fixed: event.currentTarget.value === 'fixed' ? extent : null,
              })
            }
          >
            <option value="auto">Automatické</option>
            <option value="fixed">Pevné</option>
          </select>
        </label>
      </div>
      <p>
        Vyšší frekvence znamená více kmitů za sekundu. Větší amplituda obvykle
        znamená hlasitější zvuk za stejných podmínek. Procenta nastavují sílu
        modelové vlny. Rozsah {MIN_HZ}–{MAX_HZ} Hz je zvolený pro názornou
        simulaci. Zvuk se šíří i při vyšších frekvencích.
      </p>
      <dl className="signal-details" aria-label="Veličiny vlnění">
        <div>
          <dt>Frekvence f</dt>
          <dd>{number.format(frequency)} Hz</dd>
        </div>
        <div>
          <dt>Perioda T</dt>
          <dd>{number.format(wave.period * 1000)} ms</dd>
        </div>
        <div>
          <dt>Vlnová délka λ</dt>
          <dd>
            {wave.wavelength === null
              ? 'Nedefinovaná'
              : `${number.format(wave.wavelength)} m`}
          </dd>
        </div>
        <div>
          <dt>Rychlost šíření v</dt>
          <dd>
            {wave.speed === null
              ? 'Zvuk se nešíří'
              : `${number.format(wave.speed)} m/s`}
          </dd>
        </div>
      </dl>
      <p>
        Jeden kmit trvá T = 1/f. Vlnová délka λ = v/f je vzdálenost mezi
        sousedními místy ve stejné fázi, například mezi dvěma zhuštěními.
        Rozruch urazí jednu vlnovou délku za jednu periodu, tedy v = λf.
        Rychlosti jsou orientační a závisejí na vlastnostech prostředí. Pro
        vzduch používáme hodnotu při přibližně 20 °C.
      </p>

      <div className="physics-controls">
        <button
          type="button"
          onClick={() => {
            if (running) setPhaseDegrees(phase.current * 360);
            setRunning(!running);
          }}
        >
          {running ? 'Pozastavit animaci' : 'Spustit animaci'}
        </button>
        <label>
          Rychlost animace
          <select
            value={slowdown}
            onChange={(event) => setSlowdown(Number(event.currentTarget.value))}
          >
            <option value={2000}>Pomalá</option>
            <option value={1000}>Střední</option>
            <option value={500}>Rychlá</option>
          </select>
        </label>
        <label className="physics-check">
          <input
            type="checkbox"
            checked={highlight}
            disabled={!particleColumns}
            onChange={(event) => setHighlight(event.currentTarget.checked)}
          />
          Zvýraznit částice
        </label>
        <button type="button" onClick={reset}>
          Obnovit výchozí nastavení
        </button>
        {!running && (
          <label>
            Fáze zdroje ({Math.round(phaseDegrees)}°)
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={Math.round(phaseDegrees)}
              onChange={(event) => {
                const degrees = event.currentTarget.valueAsNumber;
                phase.current = (degrees / 360) % 1;
                setPhaseDegrees(degrees);
              }}
            />
          </label>
        )}
      </div>
      <p>
        Animace běží {number.format(slowdown)}× pomaleji než modelový čas.
        Výchylky jsou názorně zvětšené a omezené, aby si částice neměnily místa.
        Grafy používají relativní stupnici od −1 do +1.
      </p>
      <figure className="physics-figure">
        <figcaption>Membrána a částice prostředí</figcaption>
        <canvas
          ref={particleCanvas}
          role="img"
          aria-label={
            vacuum
              ? 'Kmitající membrána ve vakuu bez částic'
              : particleColumns
                ? 'Vodorovné kmity částic a poloha sondy'
                : 'Membrána a poloha sondy'
          }
        />
        <p>
          {vacuum
            ? 'Membrána kmitá vodorovně.'
            : 'Směr šíření od membrány doprava →'}
          {particleColumns > 0 &&
            highlight &&
            ' Hnědé částice kmitají kolem vyznačených rovnovážných poloh.'}
        </p>
      </figure>

      {vacuum ? (
        <p>
          Zdroj může kmitat i ve vakuu. Protože zde ale není látkové prostředí,
          které by jeho kmitání přenášelo, zvuk se nemůže šířit. Sonda tu nemá
          žádný signál a tlakové grafy se nezobrazují.
        </p>
      ) : (
        <>
          <div className="physics-controls">
            <label>
              Poloha sondy v metrech · {number.format(probe)} m
              <input
                aria-label={`Poloha sondy v metrech (${probeName})`}
                aria-valuetext={`${number.format(probe)} m`}
                type="range"
                min={0}
                max={extent}
                step="any"
                value={probe}
                onChange={(event) =>
                  update({ probe: event.currentTarget.valueAsNumber })
                }
              />
            </label>
          </div>
          <p>
            Zelená značka ukazuje, kde měří {probeName}. Rozsah vzdálenosti je 0
            až {number.format(extent)} m.{' '}
            {fixed === null
              ? 'Automatické měřítko ukazuje tři vlnové délky.'
              : 'Pevné měřítko ponechává stejnou vzdálenost při změně frekvence nebo prostředí.'}
          </p>
          {canvasWidth > 0 && (!particleColumns || !spatialCurve) && (
            <p role="status">
              {!particleColumns && !spatialCurve
                ? 'V tomto měřítku jsou vlny příliš malé pro zobrazení částic i prostorové křivky.'
                : 'Částice jsou v tomto měřítku příliš blízko u sebe. Průběh vlny vidíš v prostorovém grafu.'}{' '}
              {fixed !== null && (
                <button type="button" onClick={() => update({ fixed: null })}>
                  Vrátit automatické měřítko
                </button>
              )}
            </p>
          )}
          {spatialCurve && (
            <figure className="physics-figure">
              <figcaption>Prostorový graf · {quantity}</figcaption>
              <canvas
                ref={spaceCanvas}
                role="img"
                aria-label={`${quantity} podle vzdálenosti v metrech`}
              />
              <p>
                Graf ukazuje různá místa ve stejném okamžiku. Kladné hodnoty
                znamenají zhuštění, záporné zředění. Výška křivky znázorňuje
                {medium === 'steel'
                  ? ' kompresi oceli, tedy podélné stlačení.'
                  : ' změnu tlaku.'}{' '}
                Částice přitom kmitají vodorovně.
              </p>
            </figure>
          )}
          <figure className="physics-figure">
            <figcaption>Časový graf v místě sondy · {quantity}</figcaption>
            <canvas
              ref={timeCanvas}
              role="img"
              aria-label={`${quantity} během tří period v místě sondy`}
            />
            <p>
              Graf ukazuje změnu v jednom místě během času. Zelená tečka vpravo
              ukazuje okamžitou hodnotu sondy.
              {spatialCurve &&
                ' Stejnou hodnotu označuje zelená značka v prostorovém grafu.'}{' '}
              Křivka vychází z aktuálního nastavení modelu.
            </p>
          </figure>
        </>
      )}
    </section>
  );
}
