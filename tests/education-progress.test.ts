import { describe, expect, it } from 'vitest';
import { lessons } from '../src/features/education/lessonCatalog';
import {
  courseGroups,
  firstSteps,
} from '../src/features/education/course/firstLesson';
import { curriculum } from '../src/features/education/course/curriculum';
import {
  confirmAnswer,
  emptyProgress,
  nextQuestion,
  parseProgress,
  progressCount,
  startAttempt,
  type LearningProgress,
} from '../src/features/education/learningProgress';

describe('katalog a lokální pokrok ve výuce', () => {
  it('ověří pořadí, pokusy, stabilní identifikátory a 32 jednoznačných otázek', () => {
    expect(lessons.map(({ id }) => id)).toEqual([
      'what-is-sound',
      'sound-propagation',
      'sound-properties',
      'wave-superposition',
      'sound-timbre',
      'digital-sound',
      'fourier-analysis',
      'sound-equalization',
    ]);
    expect(courseGroups.map(({ ids }) => ids.length)).toEqual([3, 2, 3]);
    expect(courseGroups.flatMap(({ ids }) => [...ids])).toEqual(
      lessons.map(({ id }) => id),
    );
    expect(new Set(firstSteps.map(({ id }) => id)).size).toBe(8);
    expect(
      firstSteps.filter(
        ({ content }) => content.kind === 'wave' || content.kind === 'string',
      ),
    ).toHaveLength(6);
    const ids = lessons.flatMap(({ quiz }) => quiz.map(({ id }) => id));
    expect(ids).toHaveLength(32);
    expect(new Set(ids).size).toBe(32);
    for (const lesson of lessons) {
      expect(lesson.quiz).toHaveLength(4);
      const steps = curriculum[lesson.id];
      expect(new Set(steps.map(({ id }) => id)).size).toBe(steps.length);
      expect(steps.at(-1)?.content.kind).toBe('quiz');
      expect(steps.some((step) => 'task' in step && step.task)).toBe(true);
      for (const question of lesson.quiz) {
        expect(question.options).toHaveLength(3);
        expect(new Set(question.options.map(({ id }) => id)).size).toBe(3);
        expect(
          question.options.filter(({ id }) => id === question.correct),
        ).toHaveLength(1);
        expect(question.explanation.length).toBeGreaterThan(25);
      }
    }
  });

  it('odmítne poškozený JSON nebo nepodporovanou verzi a zachová platnou část', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('{oops')).toEqual(emptyProgress());
    expect(parseProgress('{"version":2}')).toEqual(emptyProgress());
    const raw = JSON.stringify({
      version: 1,
      lastLesson: 'unknown',
      lessons: {
        unknown: { lastScore: 4 },
        'what-is-sound': {
          lastScore: 0,
          bestScore: 3,
          attempt: {
            questionId: 'sound-oscillation',
            selected: 'b',
            answers: [{ questionId: 'sound-source', optionId: 'b' }],
          },
        },
        'sound-propagation': {
          lastScore: 100,
          bestScore: 4,
          attempt: { questionId: 'malicious', answers: [] },
        },
        'digital-sound': {
          attempt: {
            questionId: 'digital-rate',
            selected: 'c',
            answers: [{ questionId: 'digital-mic', optionId: 'invalid' }],
          },
        },
        'sound-timbre': {
          attempt: {
            questionId: 'timbre-fundamental',
            selected: 'z',
            answers: [],
          },
        },
      },
    });
    const parsed = parseProgress(raw);
    expect(progressCount(parsed)).toBe(1);
    expect(parsed.lastLesson).toBeUndefined();
    expect(parsed.lessons['what-is-sound']?.attempt?.selected).toBe('b');
    expect(parsed.lessons['what-is-sound']?.bestScore).toBe(3);
    expect(parsed.lessons['sound-propagation']?.bestScore).toBeUndefined();
    expect(parsed.lessons['digital-sound']?.attempt).toBeUndefined();
    expect(parsed.lessons['sound-timbre']?.attempt?.selected).toBeUndefined();
    expect(Object.keys(parsed.lessons)).not.toContain('unknown');
  });

  it('projde všech 32 otázek, dokončí 8 lekcí a započítá odpověď jen jednou', () => {
    const progress: LearningProgress = emptyProgress();
    for (const lesson of lessons) {
      let entry = { attempt: startAttempt(lesson) } as NonNullable<
        LearningProgress['lessons'][keyof LearningProgress['lessons']]
      >;
      for (const question of lesson.quiz) {
        const current = entry.attempt!;
        expect(current.questionId).toBe(question.id);
        expect(nextQuestion(lesson, entry)).toBe(entry);
        const confirmed = confirmAnswer(lesson, {
          ...current,
          selected: question.correct,
        });
        expect(
          confirmAnswer(lesson, {
            ...confirmed,
            selected: question.options[0].id,
          }).answers,
        ).toEqual(confirmed.answers);
        entry = nextQuestion(lesson, { ...entry, attempt: confirmed });
      }
      expect(entry).toEqual({ lastScore: 4, bestScore: 4 });
      progress.lessons[lesson.id] = entry;
    }
    expect(progressCount(progress)).toBe(8);
    expect(progressCount(parseProgress(JSON.stringify(progress)))).toBe(8);
  });
});
