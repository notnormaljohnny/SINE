import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { startAttempt, type LessonProgress } from '../learningProgress';
import type { Lesson } from '../lessonCatalog';
import LessonQuiz from '../LessonQuiz';
import type { CourseStep } from './firstLesson';
import Demo from './Demo';
import {
  markStep,
  markTask,
  startSteps,
  type StepProgress,
} from './stepProgress';
import { SourceDiagram, StringExperiment, WaveExperiment } from './Experiments';

export default function InteractiveLesson({
  lesson,
  steps,
  entry,
  active,
  onChange,
  onList,
  onNext,
}: {
  lesson: Lesson;
  steps: readonly CourseStep[];
  entry: LessonProgress;
  active: boolean;
  onChange: (entry: LessonProgress) => void;
  onList: () => void;
  onNext?: () => void;
}) {
  const path = entry.steps ?? startSteps(Boolean(entry.attempt), steps);
  const index = steps.findIndex(({ id }) => id === path.current);
  const { id, title, text, content, task } = steps[index];
  const practicalTask = task;
  const solved =
    practicalTask !== undefined && path.solved.includes(practicalTask);
  const onSolved = () => {
    if (practicalTask) update(markTask(path, practicalTask));
  };
  const [resetRevision, resetDemo] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const quizOpen =
    content.kind === 'quiz' &&
    path.quizOpen &&
    (entry.attempt !== undefined || entry.lastScore !== undefined);

  useEffect(() => {
    if (active && !quizOpen) heading.current?.focus();
  }, [active, id, quizOpen]);

  function update(steps: StepProgress) {
    onChange({ ...entry, steps });
  }

  function go(direction: -1 | 1) {
    const step = steps[index + direction];
    if (!step) return;
    const progress =
      direction === 1 && !practicalTask ? markStep(path, id) : path;
    update({ ...progress, current: step.id, quizOpen: false });
  }

  return (
    <article className="interactive-lesson">
      <header className="course-heading">
        {(!quizOpen || entry.attempt) && (
          <button type="button" className="text-action" onClick={onList}>
            Zpět na výukovou cestu
          </button>
        )}
        <h2 id="education-lesson-title">{lesson.title}</h2>
      </header>
      <div className="course-position">
        <p>
          Krok {index + 1} z {steps.length}{' '}
          <span>
            · Dokončeno {path.completed.length} z {steps.length}
          </span>
        </p>
        <ol
          aria-label="Pozice v lekci"
          style={{ '--step-count': steps.length } as CSSProperties}
        >
          {steps.map((step, position) => (
            <li
              key={step.id}
              aria-current={step.id === id ? 'step' : undefined}
              data-completed={path.completed.includes(step.id)}
              aria-label={`${position + 1}. ${step.title}${path.completed.includes(step.id) ? ', dokončeno' : ''}`}
            >
              {position + 1}
              {path.completed.includes(step.id) && (
                <span aria-hidden="true"> ✓</span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <section aria-labelledby="course-step-title">
        <h3 id="course-step-title" ref={heading} tabIndex={-1}>
          {title}
        </h3>
        <p className="course-intro">
          {text
            .split('**')
            .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
        </p>
        {content.kind === 'demo' && (
          <>
            <Demo
              key={`${id}:${resetRevision}`}
              mode={content.mode}
              practice={content.practice}
              active={active}
              solved={solved}
              onSolved={onSolved}
            />
            <button
              type="button"
              className="text-action"
              onClick={() => resetDemo((previous) => previous + 1)}
            >
              Obnovit pokus
            </button>
          </>
        )}
        {content.kind === 'illustration' && <SourceDiagram />}
        {content.kind === 'string' && (
          <StringExperiment
            key={id}
            active={active}
            mode={content.mode}
            solved={solved}
            onSolved={onSolved}
          />
        )}
        {content.kind === 'wave' && (
          <WaveExperiment
            key={id}
            active={active}
            mode={content.mode}
            solved={solved}
            prediction={path.prediction}
            onPredict={(prediction) => update({ ...path, prediction })}
            onSolved={onSolved}
          />
        )}
        {content.kind === 'quiz' &&
          (quizOpen ? (
            <LessonQuiz
              lesson={lesson}
              progress={entry}
              interactive
              onChange={(next) =>
                onChange({
                  ...next,
                  steps: next.attempt ? path : markStep(path, id),
                })
              }
              onBack={() => update({ ...path, quizOpen: false })}
              onRetry={() =>
                onChange({
                  ...entry,
                  steps: path,
                  attempt: startAttempt(lesson),
                })
              }
              onNext={onNext}
              onList={onList}
            />
          ) : (
            <div className="course-summary">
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
              <button
                type="button"
                className="primary-action"
                onClick={() =>
                  onChange({
                    ...entry,
                    steps: { ...path, quizOpen: true },
                    attempt: entry.attempt ?? startAttempt(lesson),
                  })
                }
              >
                {entry.attempt
                  ? 'Pokračovat v kvízu'
                  : entry.lastScore !== undefined
                    ? 'Zopakovat kvíz'
                    : 'Spustit kvíz'}
              </button>
            </div>
          ))}
      </section>
      <footer className="course-footer">
        {index > 0 && (
          <button type="button" onClick={() => go(-1)}>
            Předchozí krok
          </button>
        )}
        {index < steps.length - 1 && (
          <button
            className="primary-action"
            type="button"
            onClick={() => go(1)}
          >
            Pokračovat <span aria-hidden="true">→</span>
          </button>
        )}
        {quizOpen && !entry.attempt && (
          <button
            type="button"
            onClick={() =>
              update({
                ...startSteps(false, steps),
                completed: path.completed,
                solved: path.solved,
                prediction: path.prediction,
              })
            }
          >
            Zopakovat lekci
          </button>
        )}
      </footer>
    </article>
  );
}
