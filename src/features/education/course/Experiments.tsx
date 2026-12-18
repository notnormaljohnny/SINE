import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { chartPalette, useTheme } from '../../../shell/theme';
import {
  drawParticles,
  drawSignal,
  representativePoints,
  waveRenderLayout,
} from '../physics/drawWave';
import {
  createWave,
  DEFAULT_HZ,
  sampleWave,
  type Medium,
} from '../physics/waveModel';
import { predictionOptions, type Prediction } from './firstLesson';
import {
  checkAmplitude,
  checkEquilibrium,
  checkVacuum,
  initialStringAmplitude,
  stringPosition,
} from './tasks';
import { useExperimentClock, type ExperimentClock } from './useExperimentClock';

type Feedback = { passed: boolean; text: string };

export function SourceDiagram() {
  return (
    <figure className="course-figure source-diagram">
      <svg viewBox="0 0 640 218" aria-hidden="true">
        <path className="course-axis" d="M56 90H584" />
        <path
          className="course-ghost"
          d="M56 90Q320 18 584 90 M56 90Q320 162 584 90"
        />
        <path className="course-trace" d="M56 90Q320 18 584 90" />
        <circle className="course-anchor" cx="56" cy="90" r="7" />
        <circle className="course-anchor" cx="584" cy="90" r="7" />
        <path
          className="course-vector"
          d="M320 65v44m-5-7 5 7 5-7m-10-25 5-7 5 7"
        />
        <text x="320" y="185" textAnchor="middle">
          Pohyb struny po brnknutí
        </text>
      </svg>
      <figcaption>
        Struna je zdroj. Pohyb struny vyvolá změnu tlaku v okolním vzduchu.
      </figcaption>
    </figure>
  );
}

function ClockControls({
  clock,
  onChange,
}: {
  clock: ExperimentClock;
  onChange?: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => {
          clock.toggle();
          onChange?.();
        }}
      >
        {clock.running ? 'Pozastavit pohyb' : 'Spustit pohyb'}
      </button>
      <label className="demo-slider">
        <span>
          Okamžik kmitu{' '}
          <strong>
            {clock.running
              ? 'pohyb běží'
              : `${Math.round(clock.snapshot * 100)} % cyklu`}
          </strong>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(clock.snapshot * 100)}
          aria-valuetext={`${Math.round(clock.snapshot * 100)} procent cyklu`}
          disabled={clock.running}
          onChange={(event) => {
            clock.move(event.currentTarget.valueAsNumber / 100);
            onChange?.();
          }}
        />
      </label>
    </>
  );
}

export function PracticalTask({
  title,
  hint,
  feedback,
  solved,
  onCheck,
  children,
}: {
  title: string;
  hint: string;
  feedback?: Feedback;
  solved: boolean;
  onCheck: () => void;
  children?: React.ReactNode;
}) {
  return (
    <section className="course-task">
      <h4>Praktický úkol</h4>
      <p>{title}</p>
      {children}
      <div className="course-task-actions">
        <button type="button" onClick={onCheck}>
          Ověřit výsledek
        </button>
        <details>
          <summary>Nápověda</summary>
          <p>{hint}</p>
        </details>
      </div>
      {feedback && (
        <p
          role="status"
          className="education-feedback"
          data-correct={feedback.passed}
        >
          <strong>
            {feedback.passed ? 'Úkol splněn. ' : 'Zkus pozorovat znovu. '}
          </strong>
          {feedback.text}
        </p>
      )}
      {!feedback && solved && (
        <p className="course-solved">
          Úkol už máš splněný. Pokus můžeš zopakovat.
        </p>
      )}
    </section>
  );
}

const stringWidth = 544;
const baseline = 106;
const vectorX = 330;
const modelHeight = 58;
const csNumber = new Intl.NumberFormat('cs-CZ', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

export function StringExperiment({
  active,
  mode,
  solved,
  onSolved,
}: {
  active: boolean;
  mode: 'motion' | 'position' | 'amplitude';
  solved: boolean;
  onSolved: () => void;
}) {
  const [amplitude, setAmplitude] = useState(initialStringAmplitude);
  const [increased, setIncreased] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const path = useRef<SVGPathElement>(null);
  const point = useRef<SVGCircleElement>(null);
  const vector = useRef<SVGLineElement>(null);
  const arrowId = useId();
  const maxY = (amplitude / 100) * modelHeight;

  function paint(phase: number) {
    const y = (position: number) =>
      baseline - stringPosition(amplitude, phase, position) * modelHeight;
    const coordinates = Array.from(
      { length: 41 },
      (_, i) => `${i ? 'L' : 'M'}${58 + (stringWidth * i) / 40} ${y(i / 40)}`,
    ).join(' ');
    path.current?.setAttribute('d', coordinates);
    point.current?.setAttribute('cy', String(y(0.5)));
    vector.current?.setAttribute('y2', String(y(0.5)));
    vector.current?.setAttribute(
      'marker-end',
      Math.abs(y(0.5) - baseline) < 1 ? 'none' : `url(#${arrowId})`,
    );
  }

  const clock = useExperimentClock(active, 1.8, paint);
  const { phase, snapshot } = clock;
  const repaint = useEffectEvent(() => paint(phase.current));
  useEffect(() => {
    repaint();
  }, [amplitude]);

  function check() {
    const result =
      mode === 'position'
        ? checkEquilibrium(amplitude, phase.current)
        : checkAmplitude(amplitude, increased);
    if (clock.running) clock.move(phase.current);
    setFeedback(result);
    if (result.passed) onSolved();
  }

  const displacement = stringPosition(amplitude, snapshot, 0.5) * 100;
  const shownDisplacement = Math.abs(displacement) < 0.005 ? 0 : displacement;
  return (
    <>
      <figure className="course-figure">
        <svg
          viewBox="0 0 660 200"
          role="img"
          aria-label="Model upevněné struny s označenou rovnováhou a středovým bodem"
        >
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 6 6"
              refX="5"
              refY="3"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path className="course-anchor" d="M0 0 6 3 0 6Z" />
            </marker>
          </defs>
          {mode === 'amplitude' && (
            <g>
              <path
                className="course-ghost"
                d={`M58 ${baseline - maxY}H602 M58 ${baseline + maxY}H602`}
              />
              <path
                className="course-vector"
                d={`M515 ${baseline - maxY}h16 M523 ${baseline - maxY}V${baseline} M515 ${baseline}h16`}
              />
              <text x="538" y={baseline - maxY / 2 - 4}>
                A
              </text>
            </g>
          )}
          <path className="course-axis" d={`M58 ${baseline}H602`} />
          <path className="course-trace" ref={path} />
          <circle className="course-anchor" cx="58" cy={baseline} r="5" />
          <circle className="course-anchor" cx="602" cy={baseline} r="5" />
          {mode !== 'motion' && (
            <line
              className="course-vector"
              ref={vector}
              x1={vectorX}
              x2={vectorX}
              y1={baseline}
            />
          )}
          <circle className="course-point" ref={point} cx={vectorX} r="6" />
          <text x="58" y="183">
            Rovnovážná poloha
          </text>
        </svg>
        <figcaption>
          Idealizovaná struna upevněná na obou koncích. Zobrazen je její
          nejjednodušší pravidelný kmit.
        </figcaption>
      </figure>
      <div className="course-controls">
        <ClockControls clock={clock} onChange={() => setFeedback(undefined)} />
        {mode === 'amplitude' && (
          <label className="demo-slider">
            <span>
              Relativní amplituda <strong>{amplitude} %</strong>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={amplitude}
              onChange={(event) => {
                const next = event.currentTarget.valueAsNumber;
                setAmplitude(next);
                if (next > initialStringAmplitude) setIncreased(true);
                setFeedback(undefined);
              }}
            />
          </label>
        )}
        <button
          type="button"
          className="text-action"
          onClick={() => {
            clock.move(0);
            setAmplitude(initialStringAmplitude);
            setIncreased(false);
            setFeedback(undefined);
          }}
        >
          Obnovit pokus
        </button>
      </div>
      {mode !== 'motion' && (
        <dl className="course-readout">
          <div>
            <dt>Okamžitá výchylka</dt>
            <dd>
              {clock.running
                ? 'Číselnou hodnotu zobrazí pauza'
                : `${csNumber.format(shownDisplacement)} % rozsahu modelu${shownDisplacement > 0 ? ' · nahoru' : shownDisplacement < 0 ? ' · dolů' : ' · v rovnováze'}`}
            </dd>
          </div>
          {mode === 'amplitude' && (
            <div>
              <dt>Krajní výchylky</dt>
              <dd>
                {csNumber.format(-amplitude)} % a {csNumber.format(amplitude)} %
              </dd>
            </div>
          )}
        </dl>
      )}
      {mode !== 'motion' && (
        <PracticalTask
          title={
            mode === 'position'
              ? 'Nastav prostřední bod do rovnováhy a ověř jeho výchylku.'
              : 'Zvětši amplitudu nad 45 %, porovnej krajní polohy a potom nastav 0 %.'
          }
          hint={
            mode === 'position'
              ? 'Zkus čtvrtinu nebo tři čtvrtiny cyklu. Hledej bod přímo na přerušované čáře.'
              : 'Posuvník amplitudy mění hranice pohybu. Posuvník okamžiku mění jen aktuální polohu.'
          }
          feedback={feedback}
          solved={solved}
          onCheck={check}
        />
      )}
    </>
  );
}

export function WaveExperiment({
  active,
  mode,
  solved,
  onSolved,
  prediction,
  onPredict,
  selectedMedium,
}: {
  active: boolean;
  mode: 'compression' | 'tracking' | 'vacuum';
  solved: boolean;
  onSolved: () => void;
  prediction?: Prediction;
  onPredict: (prediction: Prediction) => void;
  selectedMedium?: Medium;
}) {
  const theme = useTheme();
  const [localMedium, setMedium] = useState<Medium>('air');
  const medium = selectedMedium ?? localMedium;
  const [slow, setSlow] = useState(true);
  const [compared, setCompared] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const [width, setWidth] = useState(0);
  const particles = useRef<HTMLCanvasElement>(null);
  const pressure = useRef<HTMLCanvasElement>(null);
  const colors = useRef<ReturnType<typeof chartPalette> | undefined>(undefined);
  const wave = useMemo(() => createWave(medium, DEFAULT_HZ, 65), [medium]);
  const { extent } = wave;
  const { particleColumns } = waveRenderLayout(width);
  const points = useMemo(
    () =>
      extent === null ? [] : representativePoints(particleColumns, extent),
    [extent, particleColumns],
  );
  const tracked = points[Math.floor(points.length * 0.4)];

  function paint(phase: number) {
    if (!active || !particles.current || !colors.current) return;
    const time = phase * wave.period;
    drawParticles(
      particles.current,
      wave,
      points,
      undefined,
      time,
      mode === 'tracking' ? (tracked?.id ?? false) : false,
      colors.current,
    );
    if (extent !== null && pressure.current)
      drawSignal(
        pressure.current,
        colors.current,
        (ratio) => sampleWave(wave, ratio * extent, time)!.compression,
        extent,
        undefined,
      );
  }

  const clock = useExperimentClock(active, slow ? 3.2 : 1.65, paint);
  const repaint = useEffectEvent(() => paint(clock.phase.current));
  useEffect(() => {
    if (!active || !particles.current) return;
    colors.current = chartPalette();
    repaint();
  }, [active, theme, medium, width]);
  useEffect(() => {
    if (!active || !particles.current) return;
    const canvas = particles.current;
    const resize = () => {
      setWidth(canvas.clientWidth);
      repaint();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [active]);

  const currentParticle =
    tracked && sampleWave(wave, tracked.x, clock.snapshot * wave.period);
  const relativeDisplacement = currentParticle
    ? currentParticle.displacement * 1000
    : 0;
  const direction =
    relativeDisplacement > 0.005
      ? 'vpravo od rovnováhy'
      : relativeDisplacement < -0.005
        ? 'vlevo od rovnováhy'
        : 'v rovnováze';

  return (
    <>
      <figure className="course-figure wave-demo">
        <canvas
          ref={particles}
          role="img"
          aria-label={
            medium === 'vacuum'
              ? 'Kmitající membrána ve vakuu bez částic'
              : 'Membrána a částice vzduchu s vodorovným pohybem'
          }
        />
        {medium !== 'vacuum' && (
          <canvas
            ref={pressure}
            role="img"
            aria-label="Relativní tlak podél směru šíření. Vrcholy jsou zhuštění, údolí zředění."
          />
        )}
        <figcaption>
          {medium === 'vacuum'
            ? 'Vakuum. Membrána může kmitat, okolní částice a přenos poruchy chybějí.'
            : 'Body jsou vzorky prostředí. Model ukazuje už ustálenou vlnu v prostředí a pro názornost zvětšuje pohyb.'}
        </figcaption>
        {medium !== 'vacuum' && (
          <p className="course-key">
            <span>Vrcholy · zhuštění</span>
            <span>Údolí · zředění</span>
            {mode === 'tracking' && (
              <span>Zvýrazněný bod · sledovaná částice</span>
            )}
          </p>
        )}
      </figure>
      {width > 0 && !particleColumns && medium !== 'vacuum' && (
        <p role="status">Rozšiř okno, aby byly vidět jednotlivé částice.</p>
      )}
      <div className="course-controls">
        <ClockControls clock={clock} />
        {mode !== 'vacuum' && (
          <label>
            <input
              type="checkbox"
              checked={slow}
              onChange={(event) => setSlow(event.currentTarget.checked)}
            />{' '}
            Zpomalit pohyb
          </label>
        )}
        {selectedMedium === undefined && (
          <button
            type="button"
            className="text-action"
            onClick={() => {
              clock.move(0);
              setSlow(true);
              setMedium('air');
              setCompared(false);
              setFeedback(undefined);
            }}
          >
            Obnovit pokus
          </button>
        )}
      </div>
      {mode === 'tracking' && (
        <p className="course-key">
          <strong>Sledovaná částice:</strong>{' '}
          {clock.running ? 'Pro odečet pozastav pohyb.' : direction}.
        </p>
      )}
      {mode === 'vacuum' && (
        <PracticalTask
          title="Předpověz, co se stane ve vakuu. Změň prostředí a pozoruj membránu."
          hint="Sleduj zvlášť zdroj a okolí. V prostoru bez částic není co předávat mechanickou poruchu."
          feedback={feedback}
          solved={solved}
          onCheck={() => {
            const result = checkVacuum(wave, compared, prediction);
            setFeedback(result);
            if (result.passed) onSolved();
          }}
        >
          <fieldset className="course-choices">
            <legend>Moje předpověď</legend>
            {predictionOptions.map(([id, label]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="vacuum-prediction"
                  checked={prediction === id}
                  onChange={() => {
                    onPredict(id);
                    setFeedback(undefined);
                  }}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="course-medium">
            Prostředí{' '}
            <select
              value={medium}
              onChange={(event) => {
                setMedium(
                  event.currentTarget.value === 'vacuum' ? 'vacuum' : 'air',
                );
                setCompared(true);
                setFeedback(undefined);
              }}
            >
              <option value="air">Vzduch</option>
              <option value="vacuum">Vakuum</option>
            </select>
          </label>
        </PracticalTask>
      )}
    </>
  );
}
