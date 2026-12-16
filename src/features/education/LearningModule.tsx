import { useEffect, useRef, useState } from 'react';
import { lessons, type Experiment, type Lesson } from './lessonCatalog';
import {
  lessonStatus,
  progressCount,
  startAttempt,
  type useLearningProgress,
  type LessonId,
  type LessonProgress,
} from './learningProgress';
import LessonQuiz from './LessonQuiz';
import { wavePresets } from './wavePresets';

import InteractiveLesson from './course/InteractiveLesson';
import { courseGroups, firstLessonId, firstSteps } from './course/firstLesson';
import { isLessonInProgress } from './learningProgress';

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
        <path d="M 8 38 H 208" stroke="var(--plot-axis)" />
        <path d={path} fill="none" stroke="var(--data-1)" strokeWidth="2" />
        {diagram === 'sampling' ? (
          Array.from({ length: 9 }, (_, i) => (
            <circle
              key={i}
              cx={8 + (scale * i) / 8}
              cy={y(i / 8)}
              r="3"
              fill="var(--plot-neutral)"
            />
          ))
        ) : (
          <path
            d="M 8 68 V 76 H 208 V 68"
            fill="none"
            stroke="var(--plot-neutral)"
          />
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
  learning,
  activeId,
  quiz,
  setQuiz,
  onOpen,
  onList,
  onExperiment,
}: {
  active: boolean;
  learning: ReturnType<typeof useLearningProgress>;
  activeId: LessonId | undefined;
  quiz: boolean;
  setQuiz: (value: boolean) => void;
  onOpen: (id: LessonId) => void;
  onList: () => void;
  onExperiment: (experiment: Experiment, returnId: string) => void;
}) {
  const { progress, available, save, resetProgress } = learning;
  const [reset, setReset] = useState<'closed' | 'confirm' | 'failed'>('closed');
  const heading = useRef<HTMLHeadingElement>(null);
  const lesson = lessons.find(({ id }) => id === activeId);
  const entry = lesson ? (progress.lessons[lesson.id] ?? {}) : {};
  const count = progressCount(progress);
  const last = lessons.find(({ id }) => id === progress.lastLesson);
  const resume =
    last && isLessonInProgress(progress.lessons[last.id])
      ? last
      : lessons.find(({ id }) => isLessonInProgress(progress.lessons[id]));

  useEffect(() => {
    if (active && !quiz) heading.current?.focus();
  }, [active, activeId, quiz]);

  function open(id: LessonId) {
    setReset('closed');
    onOpen(id);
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
    <section
      className={`education-module${!lesson || lesson.id === firstLessonId ? ' education-module--course' : ''}`}
      aria-labelledby="education-title"
    >
      <h1
        className={lesson?.id === firstLessonId ? 'course-sr-only' : undefined}
        id="education-title"
        tabIndex={-1}
        ref={!lesson ? heading : undefined}
      >
        Výuka
      </h1>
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
          <div className="course-path">
            {courseGroups.map(({ title, ids }) => (
              <section key={title}>
                <h2>{title}</h2>
                <ol
                  className="education-lessons"
                  start={lessons.findIndex(({ id }) => id === ids[0]) + 1}
                >
                  {ids.map((id) => {
                    const { title, goal } = lessons.find(
                      (item) => item.id === id,
                    )!;
                    const entry = progress.lessons[id];
                    const current = resume?.id === id;
                    return (
                      <li key={id} data-resume={current}>
                        <button type="button" onClick={() => open(id)}>
                          {title}
                        </button>
                        <p>{goal}</p>
                        <p>
                          {lessonStatus(entry)}
                          {current && entry?.lastScore !== undefined
                            ? ' · Rozpracované opakování'
                            : ''}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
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
      ) : lesson.id === firstLessonId ? (
        <InteractiveLesson
          lesson={lesson}
          steps={firstSteps}
          entry={entry}
          active={active}
          onChange={(value) => storeLesson(lesson.id, value)}
          onList={onList}
          onNext={next ? () => open(next.id) : undefined}
        />
      ) : (
        <article>
          <button type="button" className="text-action" onClick={onList}>
            Přehled lekcí
          </button>
          <h2 id="education-lesson-title" tabIndex={-1} ref={heading}>
            {lesson.title}
          </h2>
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
                  <h3>{title}</h3>
                  {paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </section>
              ))}
              {'diagram' in lesson && (
                <SignalExample diagram={lesson.diagram} />
              )}
              <h3>Vyzkoušej si</h3>
              <p>
                Předvolby změní nastavení ve Skládání vln. Poslech i nahrávání
                spouštíš samostatně.
              </p>
              {lesson.experiments.map((experiment) => {
                const id = `experiment-${lesson.id}-${experiment.id}`;
                return (
                  <section key={experiment.id} className="education-experiment">
                    <h4>{experiment.title}</h4>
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
              <h3>Co si zapamatovat</h3>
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
