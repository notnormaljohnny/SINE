import { useEffect, useRef, useState } from 'react';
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
  const [hoveredPart, setHoveredPart] = useState<number>();
  const [focusedPart, setFocusedPart] = useState<number>();
  const describedPart = hoveredPart ?? focusedPart;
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

  function navigate(position: number, completeCurrent = false) {
    const step = steps[position];
    if (!step || step.id === id) return;
    const progress =
      completeCurrent && !practicalTask ? markStep(path, id) : path;
    update({
      ...progress,
      current: step.id,
      quizOpen: step.content.kind === 'quiz' && Boolean(entry.attempt),
    });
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
      <nav className="course-position" aria-label="Části lekce">
        <p>
          Část {index + 1} z {steps.length}{' '}
          <span>
            · Dokončené části {path.completed.length} z {steps.length}
          </span>
        </p>
        <ol>
          {steps.map((step, position) => {
            const completed = path.completed.includes(step.id);
            return (
              <li key={step.id} data-completed={completed}>
                <button
                  type="button"
                  aria-current={step.id === id ? 'step' : undefined}
                  aria-label={`${position + 1}. ${step.title}, ${completed ? 'dokončeno' : 'nedokončeno'}`}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== 'touch') setHoveredPart(position);
                  }}
                  onPointerLeave={() => setHoveredPart(undefined)}
                  onFocus={() => setFocusedPart(position)}
                  onBlur={() => setFocusedPart(undefined)}
                  onClick={() => navigate(position)}
                >
                  {position + 1}
                  {completed && <span aria-hidden="true"> ✓</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="course-position-name" aria-hidden="true">
          {describedPart !== undefined &&
            `${describedPart + 1}. ${steps[describedPart].title}`}
        </div>
      </nav>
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
          <button type="button" onClick={() => navigate(index - 1)}>
            Předchozí část
          </button>
        )}
        {index < steps.length - 1 && (
          <button
            className="primary-action"
            type="button"
            onClick={() => navigate(index + 1, true)}
          >
            Další část <span aria-hidden="true">→</span>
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
