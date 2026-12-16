import {
  firstSteps,
  predictionOptions,
  quizStepId,
  type Prediction,
  type StepId,
} from './firstLesson';

export const taskIds = ['displacement', 'amplitude', 'vacuum'] as const;
export type TaskId = (typeof taskIds)[number];

export interface StepProgress {
  current: StepId;
  completed: StepId[];
  solved: TaskId[];
  prediction?: Prediction;
  quizOpen?: boolean;
}

export function startSteps(legacyQuiz = false): StepProgress {
  return {
    current: legacyQuiz ? quizStepId : firstSteps[0].id,
    completed: [],
    solved: [],
    quizOpen: legacyQuiz,
  };
}

export function parseSteps(value: unknown): StepProgress | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return;
  const { current, completed, solved, prediction, quizOpen } = value as Record<
    string,
    unknown
  >;
  return {
    current:
      firstSteps.find(({ id }) => id === current)?.id ?? firstSteps[0].id,
    completed: firstSteps
      .map(({ id }) => id)
      .filter(
        (id) =>
          Array.isArray(completed) &&
          completed.includes(id) &&
          (!taskIds.some((task) => task === id) ||
            (Array.isArray(solved) && solved.includes(id))),
      ),
    solved: taskIds.filter(
      (id) => Array.isArray(solved) && solved.includes(id),
    ),
    prediction: predictionOptions.find(([id]) => id === prediction)?.[0],
    quizOpen: current === quizStepId && quizOpen === true,
  };
}

function addOnce<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values : [...values, value];
}

export function markStep(progress: StepProgress, id: StepId) {
  return { ...progress, completed: addOnce(progress.completed, id) };
}

export function markTask(progress: StepProgress, id: TaskId) {
  return { ...markStep(progress, id), solved: addOnce(progress.solved, id) };
}
