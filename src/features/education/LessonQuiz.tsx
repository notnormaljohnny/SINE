import { useEffect, useRef } from 'react';
import {
  confirmAnswer,
  nextQuestion,
  type LessonProgress,
} from './learningProgress';
import type { Lesson } from './lessonCatalog';

export default function LessonQuiz({
  lesson,
  progress,
  onChange,
  onBack,
  onRetry,
  onNext,
  onList,
  interactive = false,
}: {
  lesson: Lesson;
  progress: LessonProgress;
  onChange: (progress: LessonProgress) => void;
  onBack: () => void;
  onRetry: () => void;
  onNext?: () => void;
  onList?: () => void;
  interactive?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const { attempt, lastScore, bestScore } = progress;
  const index = lesson.quiz.findIndex(({ id }) => id === attempt?.questionId);
  const question = lesson.quiz[index];
  const answer = attempt?.answers.find(
    ({ questionId }) => questionId === question?.id,
  );
  useEffect(() => {
    heading.current?.focus();
  }, [question?.id]);
  useEffect(() => {
    if (answer) feedback.current?.focus();
  }, [answer]);

  if (!attempt || !question) {
    return (
      <section
        className={interactive ? 'course-quiz' : undefined}
        aria-labelledby="education-quiz-title"
      >
        <h3 id="education-quiz-title" tabIndex={-1} ref={heading}>
          Výsledek kvízu
        </h3>
        <p>
          Správně {lastScore} z {lesson.quiz.length}. Nejlepší výsledek{' '}
          {bestScore} z {lesson.quiz.length}.
        </p>
        <div className="recorder-controls">
          <button type="button" onClick={onRetry}>
            Zopakovat kvíz
          </button>
          <button type="button" onClick={onBack}>
            Zpět k výkladu
          </button>
          {onList && (
            <button type="button" onClick={onList}>
              Zpět na výukovou cestu
            </button>
          )}
          {onNext && (
            <button type="button" onClick={onNext}>
              Další lekce
            </button>
          )}
        </div>
      </section>
    );
  }
  const correct = question.options.find(({ id }) => id === question.correct);
  return (
    <section
      className={interactive ? 'course-quiz' : undefined}
      aria-labelledby="education-quiz-title"
    >
      <h3 id="education-quiz-title" tabIndex={-1} ref={heading}>
        Otázka {index + 1} z {lesson.quiz.length}
      </h3>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!answer && attempt.selected)
            onChange({ ...progress, attempt: confirmAnswer(lesson, attempt) });
        }}
      >
        <fieldset disabled={Boolean(answer)}>
          <legend>{question.prompt}</legend>
          {question.options.map(({ id, label }) => (
            <label key={id} className="education-answer">
              <input
                type="radio"
                name={question.id}
                value={id}
                checked={(answer?.optionId ?? attempt.selected) === id}
                onChange={() =>
                  onChange({
                    ...progress,
                    attempt: { ...attempt, selected: id },
                  })
                }
              />{' '}
              {label}
            </label>
          ))}
        </fieldset>
        {answer ? (
          <>
            <p
              className="education-feedback"
              data-correct={answer.optionId === question.correct}
              tabIndex={-1}
              ref={feedback}
            >
              <strong>
                {answer.optionId === question.correct
                  ? 'Správně.'
                  : 'Správná odpověď je „' + correct?.label + '“.'}
              </strong>{' '}
              {question.explanation}
            </p>
            <button
              type="button"
              className={interactive ? 'primary-action' : undefined}
              onClick={() => onChange(nextQuestion(lesson, progress))}
            >
              {index === lesson.quiz.length - 1
                ? 'Zobrazit výsledek'
                : 'Další otázka'}
            </button>
          </>
        ) : (
          <button
            type="submit"
            className={interactive ? 'primary-action' : undefined}
            disabled={!attempt.selected}
          >
            Potvrdit odpověď
          </button>
        )}{' '}
        <button type="button" onClick={onBack}>
          Zpět k výkladu
        </button>
      </form>
    </section>
  );
}
