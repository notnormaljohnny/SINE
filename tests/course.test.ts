import { curriculum } from '../src/features/education/course/curriculum';
import {
  aliasFrequency,
  quantizeSample,
} from '../src/features/education/course/DigitalDemos';
import { travelMilliseconds } from '../src/features/education/course/PhysicalDemos';
import { expect, it } from 'vitest';
import {
  checkAmplitude,
  checkEquilibrium,
  checkVacuum,
  stringPosition,
} from '../src/features/education/course/tasks';
import {
  markStep,
  markTask,
  parseSteps,
  startSteps,
} from '../src/features/education/course/stepProgress';
import {
  createWave,
  sampleWave,
} from '../src/features/education/physics/waveModel';
import { parseProgress } from '../src/features/education/learningProgress';

it('struna má pevné konce a okamžitou nulu i při nenulové amplitudě', () => {
  expect(stringPosition(80, 0.1, 0)).toBe(0);
  expect(stringPosition(80, 0.1, 1)).toBe(0);
  expect(stringPosition(80, 0, 0.5)).toBeCloseTo(0.8);
  expect(stringPosition(80, 0.5, 0.5)).toBeCloseTo(-0.8);
  expect(checkEquilibrium(80, 0.2505).passed).toBe(true);
  expect(checkEquilibrium(80, 0.26).passed).toBe(false);
  expect(checkEquilibrium(0, 0.25).passed).toBe(false);
});

it('ověří nejprve zvětšení amplitudy a následně skutečnou nulu', () => {
  expect(checkAmplitude(0, false).passed).toBe(false);
  expect(checkAmplitude(45, true).passed).toBe(false);
  expect(checkAmplitude(0, true).passed).toBe(true);
  expect(stringPosition(0, 0.19, 0.45)).toBeCloseTo(0);
});

it('kontroluje skutečnou absenci komprese a výchylky částic ve vakuu', () => {
  const air = createWave('air', 200, 65);
  const vacuum = createWave('vacuum', 200, 65);
  expect(air.extent).toBeCloseTo(5.145);
  expect(sampleWave(air, 0, 0)?.compression).toBe(0.65);
  expect(sampleWave(vacuum, 0, 0)).toBeNull();
  expect(checkVacuum(air, true, 'source-only').passed).toBe(false);
  expect(checkVacuum(vacuum, false, 'source-only').passed).toBe(false);
  expect(checkVacuum(vacuum, true).passed).toBe(false);
  expect(checkVacuum(vacuum, true, 'both').text).toContain('jiný výsledek');
  expect(checkVacuum(vacuum, true, 'source-only').passed).toBe(true);
});

it('přijme historické skóre i kvíz bez připsání kroků a ověří přidané položky', () => {
  const raw = {
    version: 1,
    lastLesson: 'what-is-sound',
    lessons: {
      'what-is-sound': {
        lastScore: 2,
        bestScore: 3,
        attempt: {
          questionId: 'sound-oscillation',
          selected: 'b',
          answers: [{ questionId: 'sound-source', optionId: 'b' }],
        },
      },
    },
  };
  const entry = parseProgress(JSON.stringify(raw)).lessons['what-is-sound'];
  expect(entry).toMatchObject({
    lastScore: 2,
    bestScore: 3,
    attempt: { questionId: 'sound-oscillation', selected: 'b' },
  });
  expect(entry?.steps).toBeUndefined();
  expect(startSteps(Boolean(entry?.attempt))).toMatchObject({
    current: 'review',
    completed: [],
    solved: [],
  });
  expect(
    parseSteps({
      current: 'unknown',
      completed: ['source', 'displacement', 'source', 'unknown'],
      solved: ['vacuum', 'vacuum', 'unknown'],
      prediction: 1,
      quizOpen: true,
    }),
  ).toEqual({
    current: 'source',
    completed: ['source'],
    solved: ['vacuum'],
    prediction: undefined,
    quizOpen: false,
  });
  const practice = markTask(markStep(startSteps(), 'source'), 'vacuum');
  expect(markTask(practice, 'vacuum')).toEqual(practice);
  expect(parseSteps(JSON.parse(JSON.stringify(practice)))).toEqual({
    ...practice,
    prediction: undefined,
  });
});

it('odliší doby na společné dráze a pro vakuum čas neurčí', () => {
  expect(travelMilliseconds('air')).toBeCloseTo(29.1545);
  expect(travelMilliseconds('water')).toBeCloseTo(6.7568);
  expect(travelMilliseconds('steel')).toBeCloseTo(1.6779);
  expect(travelMilliseconds('vacuum')).toBeNull();
});

it('alias a původní sinus mají stejné hodnoty ve vzorkovacích okamžicích', () => {
  expect(aliasFrequency(7, 10)).toBe(3);
  for (let i = 0; i <= 10; i++)
    expect(Math.sin((2 * Math.PI * 7 * i) / 10 + 0.31)).toBeCloseTo(
      Math.sin((-2 * Math.PI * 3 * i) / 10 + 0.31),
      10,
    );
  expect(quantizeSample(0.341, 5)).toBe(0.5);
  expect(quantizeSample(-0.341, 5)).toBe(-0.5);
  expect(quantizeSample(1, 5)).toBe(1);
});

it('rozpozná a obnoví postup všech lekcí po stejné revizi schématu', () => {
  const entries = Object.entries(curriculum).map(([id, steps]) => [
    id,
    {
      steps: {
        ...startSteps(false, steps),
        current: steps[1].id,
        completed: [steps[0].id],
        solved: ['invalid'],
      },
      lastScore: 2,
      bestScore: 3,
    },
  ]);
  const stored = parseProgress(
    JSON.stringify({ version: 1, lessons: Object.fromEntries(entries) }),
  );
  for (const [id, steps] of Object.entries(curriculum)) {
    const lesson = stored.lessons[id as keyof typeof curriculum];
    expect(lesson?.steps).toMatchObject({
      current: steps[1].id,
      completed: [steps[0].id],
      solved: [],
    });
    expect(lesson?.lastScore).toBe(2);
    expect(lesson?.bestScore).toBe(3);
  }
});
