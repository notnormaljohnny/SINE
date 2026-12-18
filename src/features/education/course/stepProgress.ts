import {
  firstSteps,
  predictionOptions,
  type CourseStep,
  type Prediction,
} from './firstLesson';

export interface StepProgress {
  current: string;
  completed: string[];
  solved: string[];
  prediction?: Prediction;
  quizOpen?: boolean;
}

export function startSteps(
  legacyQuiz = false,
  steps: readonly CourseStep[] = firstSteps,
): StepProgress {
  return {
    current: (legacyQuiz ? steps.at(-1)! : steps[0]).id,
    completed: [],
    solved: [],
    quizOpen: legacyQuiz,
  };
}

export function parseSteps(
  value: unknown,
  steps: readonly CourseStep[] = firstSteps,
): StepProgress | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return;
  const { current, completed, solved, prediction, quizOpen } = value as Record<
    string,
    unknown
  >;
  return {
    current: steps.find(({ id }) => id === current)?.id ?? steps[0].id,
    completed: steps
      .filter(
        ({ id, task }) =>
          Array.isArray(completed) &&
          completed.includes(id) &&
          (!task || (Array.isArray(solved) && solved.includes(task))),
      )
      .map(({ id }) => id),
    solved: steps.flatMap(({ task }) =>
      task && Array.isArray(solved) && solved.includes(task) ? [task] : [],
    ),
    prediction: predictionOptions.find(([id]) => id === prediction)?.[0],
    quizOpen: current === steps.at(-1)?.id && quizOpen === true,
  };
}

function addOnce(values: string[], value: string) {
  return values.includes(value) ? values : [...values, value];
}
export function markStep(progress: StepProgress, id: string) {
  return { ...progress, completed: addOnce(progress.completed, id) };
}
export function markTask(progress: StepProgress, id: string) {
  return { ...markStep(progress, id), solved: addOnce(progress.solved, id) };
}
