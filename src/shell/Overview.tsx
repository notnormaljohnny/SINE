import type { LessonId } from '../features/education/learningProgress';

export const tools = [
  ['physics', 'Fyzika zvuku', 'Sleduj pohyb částic a šíření tlakové vlny.'],
  [
    'recorder',
    'Nahrávání a spektrum',
    'Nahraj zvuk a zjisti, které frekvence obsahuje.',
  ],
  [
    'fourier',
    'Fourierův rozklad',
    'Rozlož krátký úsek zvuku na sinusové složky.',
  ],
  [
    'synthesis',
    'Skládání vln',
    'Sečti sinusovky a poslechni si výslednou vlnu.',
  ],
] as const;

export type Tool = (typeof tools)[number][0];

const sinePath = Array.from({ length: 129 }, (_, index) => {
  const phase = index / 128;
  return `${index === 0 ? 'M' : 'L'} ${24 + 328 * phase} ${82 - 47 * Math.sin(4 * Math.PI * phase)}`;
}).join(' ');

export default function Overview({
  completed,
  total,
  last,
  lastPosition,
  next,
  resuming,
  onLearn,
  onTool,
}: {
  completed: number;
  total: number;
  last?: string;
  lastPosition?: string;
  next?: LessonId;
  resuming: boolean;
  onLearn: (lesson?: LessonId) => void;
  onTool: (tool: Tool) => void;
}) {
  const action = resuming
    ? 'Pokračovat v lekci'
    : completed === total
      ? 'Zopakovat lekce'
      : last
        ? 'Pokračovat další lekcí'
        : 'Začít první lekcí';

  return (
    <section className="overview" aria-labelledby="overview-title">
      <h1 id="overview-title" tabIndex={-1}>
        Přehled
      </h1>
      <div className="overview-workbench">
        <section
          className="overview-learning"
          aria-labelledby="overview-learning-title"
        >
          <h2 id="overview-learning-title">Výuka zvuku</h2>
          <p>
            Od kmitání a šíření zvuku až po frekvenční rozklad a ekvalizaci.
          </p>
          <label className="overview-progress">
            <span>Dokončené lekce</span>
            <strong>
              {completed} / {total}
            </strong>
            <progress value={completed} max={total} />
          </label>
          {last && (
            <p className="overview-last">
              Naposledy otevřeno <strong>{last}</strong>
              {lastPosition && (
                <>
                  <br />
                  {lastPosition}
                </>
              )}
            </p>
          )}
          <button
            type="button"
            className="primary-action"
            onClick={() => onLearn(next)}
          >
            {action} <span aria-hidden="true">→</span>
          </button>
        </section>
        <figure className="overview-signal">
          <svg viewBox="0 0 376 185" aria-hidden="true">
            <path
              className="signal-grid"
              d="M24 35H352 M24 129H352 M106 24V140 M188 24V140 M270 24V140 M352 24V140"
            />
            <path className="signal-axis" d="M24 24V140 M24 82H358" />
            <path className="signal-trace" d={sinePath} />
            <g className="signal-label">
              <text x="24" y="163">
                0
              </text>
              <text x="188" y="163" textAnchor="middle">
                2π
              </text>
              <text x="352" y="163" textAnchor="end">
                4π
              </text>
            </g>
          </svg>
          <figcaption>
            Sinusová vlna <span>Fáze v radiánech</span>
          </figcaption>
        </figure>
      </div>
      <section className="overview-lab" aria-labelledby="overview-lab-title">
        <h2 id="overview-lab-title">Laboratoř</h2>
        <ul className="overview-tools">
          {tools.map(([id, title, description]) => (
            <li key={id}>
              <button
                type="button"
                className="tool-link"
                onClick={() => onTool(id)}
              >
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
