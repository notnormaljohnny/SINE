import { useEffect, useRef, useState } from 'react';
import { lessons, type Experiment, type Lesson } from './lessonCatalog';
import {
  lessonStatus,
  progressCount,
  startAttempt,
  useLearningProgress,
  type LessonId,
  type LessonProgress,
} from './learningProgress';
import LessonQuiz from './LessonQuiz';
import { wavePresets } from './wavePresets';

function SignalExample({
  diagram,
}: {
  diagram: NonNullable<Lesson['diagram']>;
}) {
  const scale = 200;
  const y = (fraction: number) => 38 - 26 * Math.sin(2 * Math.PI * fraction);
  const path = Array.from(
    { length: 65 },
    (_, i) => `${i === 0 ? 'M' : 'L'} ${8 + (scale * i) / 64} ${y(i / 64)}`,
  ).join(' ');
  return (
    <figure className="education-example">
      <svg viewBox="0 0 216 85" aria-hidden="true">
        <path d="M 8 38 H 208" stroke="#888" />
        <path d={path} fill="none" stroke="#075a9c" strokeWidth="2" />
        {diagram === 'sampling' ? (
          Array.from({ length: 9 }, (_, i) => (
            <circle
              key={i}
              cx={8 + (scale * i) / 8}
              cy={y(i / 8)}
              r="3"
              fill="#222"
            />
          ))
        ) : (
          <path d="M 8 68 V 76 H 208 V 68" fill="none" stroke="#222" />
        )}
      </svg>
      <figcaption>
        {diagram === 'sampling'
          ? 'Tečky označují vzorky odebrané v pravidelných časových krocích zleva doprava.'
          : 'Závorka na časové ose vyznačuje jeden celý kmit, tedy periodu T.'}
      </figcaption>
    </figure>
  );
}

function experimentLabel(experiment: Experiment) {
  switch (experiment.target.tool) {
    case 'physics':
      return 'Otevřít simulaci';
    case 'recorder':
      return 'Otevřít nahrávání a spektrum';
    case 'fourier':
      return 'Otevřít Fourierův rozklad';
    case 'equalizer':
      return 'Otevřít ekvalizér';
    case 'synthesis': {
      const preset = experiment.target.preset;
      return `Načíst předvolbu ${wavePresets.find(({ id }) => id === preset)?.title}`;
    }
  }
}

export default function LearningModule({
  active,
  onExperiment,
}: {
  active: boolean;
  onExperiment: (experiment: Experiment, returnId: string) => void;
}) {
  const { progress, available, save, resetProgress } = useLearningProgress();
  const [activeId, setActiveId] = useState<LessonId>();
  const [quiz, setQuiz] = useState(false);
  const [reset, setReset] = useState<'closed' | 'confirm' | 'failed'>('closed');
  const heading = useRef<HTMLHeadingElement>(null);
  const lesson = lessons.find(({ id }) => id === activeId);
  const entry = lesson ? (progress.lessons[lesson.id] ?? {}) : {};
  const count = progressCount(progress);
  const last = lessons.find(({ id }) => id === progress.lastLesson);
  const resume =
    last &&
    (progress.lessons[last.id]?.attempt ||
      progress.lessons[last.id]?.lastScore === undefined)
      ? last
      : lessons.find(
          ({ id }) =>
            progress.lessons[id]?.attempt ||
            lessonStatus(progress.lessons[id]) === 'Rozpracováno',
        );

  useEffect(() => {
    if (active && !quiz) heading.current?.focus();
  }, [active, activeId, quiz]);

  function open(id: LessonId) {
    setActiveId(id);
    setQuiz(Boolean(progress.lessons[id]?.attempt));
    setReset('closed');
    save({
      ...progress,
      lastLesson: id,
      lessons: {
        ...progress.lessons,
        [id]: progress.lessons[id] ?? {},
      },
    });
  }

  function storeLesson(id: LessonId, next: LessonProgress) {
    save({
      ...progress,
      lastLesson: id,
      lessons: { ...progress.lessons, [id]: next },
    });
  }

  const next = lesson && lessons[lessons.indexOf(lesson) + 1];

  return (
    <section className="education-module" aria-labelledby="education-title">
      <h2
        id="education-title"
        tabIndex={-1}
        ref={!lesson ? heading : undefined}
      >
        Výuka
      </h2>
      {!available && (
        <p role="status">
          Ukládání pokroku je nedostupné. Pokrok je k dispozici během této
          relace.
        </p>
      )}
      {!lesson ? (
        <>
          <p>
            Osm lekcí tě provede od kmitání struny k rozboru a úpravě zvuku.
            Lekce můžeš otevřít v libovolném pořadí.
          </p>
          <label>
            Hotovo {count} z {lessons.length} lekcí ·{' '}
            {(100 * count) / lessons.length} %
            <progress value={count} max={lessons.length} />
          </label>
          {resume && (
            <p>
              <button type="button" onClick={() => open(resume.id)}>
                Pokračovat · {resume.title}
              </button>
            </p>
          )}
          <ol className="education-lessons">
            {lessons.map(({ id, title, goal }) => (
              <li key={id}>
                <button type="button" onClick={() => open(id)}>
                  {title}
                </button>
                <p>{goal}</p>
                <p>{lessonStatus(progress.lessons[id])}</p>
              </li>
            ))}
          </ol>
          {reset !== 'closed' ? (
            <div className="education-reset">
              <p>
                Smažou se stavy lekcí, rozpracované kvízy, výsledky a celkový
                pokrok. Nahrávky zůstanou dostupné.
              </p>
              {reset === 'failed' && (
                <p role="alert">
                  Uložený výukový pokrok se nepodařilo vymazat. Pokrok zůstal
                  zachován. Reset můžeš zkusit znovu.
                </p>
              )}
              <div className="recorder-controls">
                <button
                  type="button"
                  onClick={() => {
                    if (!resetProgress()) {
                      setReset('failed');
                      return;
                    }
                    setReset('closed');
                    heading.current?.focus();
                  }}
                >
                  Potvrdit smazání pokroku
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setReset('closed');
                    heading.current?.focus();
                  }}
                >
                  Zrušit reset
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setReset('confirm')}>
              Resetovat výukový pokrok
            </button>
          )}
        </>
      ) : (
        <article>
          <button
            type="button"
            onClick={() => {
              setQuiz(false);
              setActiveId(undefined);
            }}
          >
            Přehled lekcí
          </button>
          <h3 id="education-lesson-title" tabIndex={-1} ref={heading}>
            {lesson.title}
          </h3>
          {quiz ? (
            <LessonQuiz
              key={lesson.id}
              lesson={lesson}
              progress={entry}
              onChange={(value) => storeLesson(lesson.id, value)}
              onBack={() => setQuiz(false)}
              onRetry={() =>
                storeLesson(lesson.id, {
                  ...entry,
                  attempt: startAttempt(lesson),
                })
              }
              onNext={next ? () => open(next.id) : undefined}
            />
          ) : (
            <>
              <p>{lesson.intro}</p>
              <p>
                <strong>Cíl lekce</strong> · {lesson.goal}
              </p>
              {lesson.sections.map(({ title, paragraphs }) => (
                <section key={title}>
                  <h4>{title}</h4>
                  {paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </section>
              ))}
              {'diagram' in lesson && (
                <SignalExample diagram={lesson.diagram} />
              )}
              <h4>Vyzkoušej si</h4>
              <p>
                Předvolby změní nastavení ve Skládání vln. Poslech i nahrávání
                spouštíš samostatně.
              </p>
              {lesson.experiments.map((experiment) => {
                const id = `experiment-${lesson.id}-${experiment.id}`;
                return (
                  <section key={experiment.id} className="education-experiment">
                    <h5>{experiment.title}</h5>
                    <ol>
                      {experiment.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <p>{experiment.observe}</p>
                    <button
                      id={id}
                      type="button"
                      onClick={() => onExperiment(experiment, id)}
                    >
                      {experimentLabel(experiment)}
                    </button>
                    <details>
                      <summary>Co bys měl pozorovat?</summary>
                      <p>{experiment.result}</p>
                    </details>
                  </section>
                );
              })}
              <h4>Co si zapamatovat</h4>
              <ul>
                {lesson.summary.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {entry.lastScore !== undefined && (
                <p>
                  Poslední výsledek {entry.lastScore} ze 4. Nejlepší výsledek{' '}
                  {entry.bestScore} ze 4.
                </p>
              )}
              <div className="recorder-controls">
                <button
                  type="button"
                  onClick={() => {
                    if (!entry.attempt)
                      storeLesson(lesson.id, {
                        ...entry,
                        attempt: startAttempt(lesson),
                      });
                    setQuiz(true);
                  }}
                >
                  {entry.attempt
                    ? 'Pokračovat v kvízu'
                    : entry.lastScore !== undefined
                      ? 'Zopakovat kvíz'
                      : 'Spustit kvíz'}
                </button>
                {next && (
                  <button type="button" onClick={() => open(next.id)}>
                    Další lekce
                  </button>
                )}
              </div>
            </>
          )}
        </article>
      )}
    </section>
  );
}
