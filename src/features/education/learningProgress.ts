import { useState } from 'react';
import { lessons, type Lesson } from './lessonCatalog';
import { firstLessonId } from './course/firstLesson';
import { parseSteps, type StepProgress } from './course/stepProgress';

export const PROGRESS_KEY = 'sine.education.progress.v1';
export type LessonId = (typeof lessons)[number]['id'];

interface Answer {
  questionId: string;
  optionId: string;
}

export interface Attempt {
  questionId: string;
  selected?: string;
  answers: Answer[];
}

export interface LessonProgress {
  attempt?: Attempt;
  lastScore?: number;
  bestScore?: number;
  steps?: StepProgress;
}

export interface LearningProgress {
  version: 1;
  lastLesson?: LessonId;
  lessons: Partial<Record<LessonId, LessonProgress>>;
}

export function emptyProgress(): LearningProgress {
  return { version: 1, lessons: {} };
}

export function lessonStatus(progress?: LessonProgress) {
  if (!progress) return 'Nezahájeno';
  return progress.lastScore === undefined ? 'Rozpracováno' : 'Dokončeno';
}

export function isLessonInProgress(entry?: LessonProgress) {
  return Boolean(
    entry &&
    (entry.attempt ||
      entry.lastScore === undefined ||
      (entry.steps &&
        (entry.steps.current !== 'review' ||
          !entry.steps.completed.includes('review')))),
  );
}

export function progressCount(progress: LearningProgress) {
  return lessons.filter(
    ({ id }) => progress.lessons[id]?.lastScore !== undefined,
  ).length;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function validOption(
  lesson: Lesson,
  questionId: string,
  optionId: unknown,
): optionId is string {
  return (
    lesson.quiz
      .find(({ id }) => id === questionId)
      ?.options.some(({ id }) => id === optionId) ?? false
  );
}

function parseAttempt(value: unknown, lesson: Lesson): Attempt | undefined {
  const attempt = record(value);
  if (!attempt || !Array.isArray(attempt.answers)) return undefined;
  const index = lesson.quiz.findIndex(({ id }) => id === attempt.questionId);
  if (index < 0 || ![index, index + 1].includes(attempt.answers.length))
    return undefined;
  const answers: Answer[] = [];
  for (const [position, value] of attempt.answers.entries()) {
    const answer = record(value);
    const questionId = lesson.quiz[position].id;
    if (
      !answer ||
      answer.questionId !== questionId ||
      !validOption(lesson, questionId, answer.optionId)
    )
      return undefined;
    answers.push({ questionId, optionId: answer.optionId });
  }
  const questionId = lesson.quiz[index].id;
  const selected =
    answers.length === index &&
    validOption(lesson, questionId, attempt.selected)
      ? attempt.selected
      : undefined;
  return { questionId, answers, selected };
}

export function parseProgress(raw: string | null): LearningProgress {
  const result = emptyProgress();
  if (raw === null) return result;
  let data;
  try {
    data = record(JSON.parse(raw));
  } catch {
    return result;
  }
  if (data?.version !== 1) return result;
  const entries = record(data.lessons);
  const knownLast = lessons.find(({ id }) => id === data.lastLesson);
  for (const lesson of lessons) {
    const entry = record(entries?.[lesson.id]);
    if (!entry) continue;
    const validScore = (score: unknown): score is number =>
      typeof score === 'number' &&
      Number.isInteger(score) &&
      score >= 0 &&
      score <= lesson.quiz.length;
    const lastScore = validScore(entry.lastScore) ? entry.lastScore : undefined;
    const bestScore =
      lastScore === undefined
        ? undefined
        : validScore(entry.bestScore)
          ? Math.max(lastScore, entry.bestScore)
          : lastScore;
    result.lessons[lesson.id] = {
      attempt: parseAttempt(entry.attempt, lesson),
      lastScore,
      bestScore,
      ...(lesson.id === firstLessonId && entry.steps !== undefined
        ? { steps: parseSteps(entry.steps) }
        : {}),
    };
  }
  if (knownLast && result.lessons[knownLast.id])
    result.lastLesson = knownLast.id;
  return result;
}

export function startAttempt(lesson: Lesson): Attempt {
  return { questionId: lesson.quiz[0].id, answers: [] };
}

export function confirmAnswer(lesson: Lesson, attempt: Attempt): Attempt {
  if (
    attempt.answers.some(
      ({ questionId }) => questionId === attempt.questionId,
    ) ||
    !validOption(lesson, attempt.questionId, attempt.selected)
  )
    return attempt;
  return {
    questionId: attempt.questionId,
    answers: [
      ...attempt.answers,
      { questionId: attempt.questionId, optionId: attempt.selected },
    ],
  };
}

export function quizScore(lesson: Lesson, attempt: Attempt) {
  return lesson.quiz.filter(({ id, correct }) =>
    attempt.answers.some(
      ({ questionId, optionId }) => questionId === id && optionId === correct,
    ),
  ).length;
}

export function nextQuestion(
  lesson: Lesson,
  progress: LessonProgress,
): LessonProgress {
  const attempt = progress.attempt;
  if (
    !attempt ||
    !attempt.answers.some(({ questionId }) => questionId === attempt.questionId)
  )
    return progress;
  const next = lesson.quiz[attempt.answers.length];
  if (next)
    return {
      ...progress,
      attempt: { questionId: next.id, answers: attempt.answers },
    };
  const lastScore = quizScore(lesson, attempt);
  return {
    ...progress,
    attempt: undefined,
    lastScore,
    bestScore: Math.max(lastScore, progress.bestScore ?? 0),
  };
}

function load() {
  try {
    return {
      progress: parseProgress(window.localStorage.getItem(PROGRESS_KEY)),
      available: true,
    };
  } catch {
    return { progress: emptyProgress(), available: false };
  }
}

export function useLearningProgress() {
  const [state, setState] = useState(load);

  function save(progress: LearningProgress) {
    let available = true;
    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      available = false;
    }
    setState({ progress, available });
  }

  function resetProgress() {
    try {
      window.localStorage.removeItem(PROGRESS_KEY);
    } catch {
      return false;
    }
    setState((current) => ({ ...current, progress: emptyProgress() }));
    return true;
  }

  return { ...state, save, resetProgress };
}
