// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { lessons } from '../src/features/education/lessonCatalog';
import { PROGRESS_KEY } from '../src/features/education/learningProgress';
import { PREFERENCES_KEY } from '../src/shell/theme';
import { wavePresets } from '../src/features/education/wavePresets';

let container: HTMLDivElement;
let root: Root;
const getUserMedia = vi.fn();
const AudioContext = vi.fn();
const stored = new Map<string, string>();
const persistence = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => {
    stored.set(key, value);
  },
  removeItem: (key: string) => {
    stored.delete(key);
  },
};
const storage = {
  load: vi.fn(async () => undefined),
  save: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
};

function button(label: string) {
  const candidates = Array.from(container.querySelectorAll('button'));
  const match = candidates.find(
    (candidate) =>
      !candidate.closest('[hidden]') && candidate.textContent?.trim() === label,
  );
  expect(match, label).toBeTruthy();
  return match!;
}

function click(label: string) {
  return act(async () => button(label).click());
}

async function reachQuiz() {
  for (let step = 1; step < 8; step++) await click('Pokračovat →');
}

function option(id: string) {
  return container.querySelector<HTMLInputElement>(
    `.education-module input[value="${id}"]`,
  )!;
}

async function render() {
  root = createRoot(container);
  await act(async () => root.render(<App storage={storage} />));
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('AudioContext', AudioContext);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  stored.clear();
  vi.stubGlobal('localStorage', persistence);
  container = document.createElement('div');
  document.body.append(container);
  await render();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('otevře všech osm lekcí a jejich experimenty bez spuštění zvuku nebo mikrofonu', async () => {
  expect(
    container.querySelector('#nav-overview')?.getAttribute('aria-current'),
  ).toBe('page');
  await click('Výuka');
  expect(container.querySelectorAll('.education-lessons li')).toHaveLength(8);
  expect(container.querySelectorAll('.course-path > section')).toHaveLength(3);
  for (const lesson of lessons) {
    await click(lesson.title);
    for (const experiment of lesson.experiments) {
      const id = `experiment-${lesson.id}-${experiment.id}`;
      const trigger = container.querySelector<HTMLButtonElement>(`#${id}`)!;
      const { target } = experiment;
      await act(async () => trigger.click());
      const tab = target.tool === 'equalizer' ? 'recorder' : target.tool;
      expect(
        container.querySelector(`#tab-${tab}`)?.getAttribute('aria-selected'),
      ).toBe('true');
      if (target.tool === 'synthesis') {
        expect(
          container.querySelector<HTMLSelectElement>('#synthesis select')
            ?.value,
        ).toBe(target.preset);
        const frequencies = wavePresets
          .find(({ id }) => id === target.preset)
          ?.components.map(({ frequency }) => frequency);
        expect(
          [
            ...container.querySelectorAll<HTMLInputElement>(
              '#synthesis input[type=number]',
            ),
          ].map((input) => input.valueAsNumber),
        ).toEqual(frequencies);
      }
      if (target.tool === 'fourier')
        expect(button('Přejít na nahrávání')).toBeTruthy();
      await click('Zpět k lekci');
      expect(
        container.querySelector('#education-lesson-title')?.textContent,
      ).toBe(lesson.title);
      expect(document.activeElement?.id).toBe(id);
    }
    if (lesson === lessons[0]) {
      expect(container.querySelector('#course-step-title')?.textContent).toBe(
        'Kde se bere zvuk?',
      );
      expect(container.querySelector('.education-return')).toBeNull();
      await click('Zpět na výukovou cestu');
    } else await click('Přehled lekcí');
  }
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
  expect(storage.save).not.toHaveBeenCalled();
});

it('obnoví výběr i rozpracovanou otázku, vysvětlí chybu a zachová nejlepší skóre', async () => {
  await click('Výuka');
  await click(lessons[0].title);
  await reachQuiz();
  await click('Spustit kvíz');
  expect(button('Potvrdit odpověď').disabled).toBe(true);
  await act(async () => option('b').click());
  await click('Zpět k výkladu');
  await click('Předchozí krok');
  expect(container.querySelector('.wave-demo canvas')).not.toBeNull();
  await click('Pokračovat →');
  await click('Pokračovat v kvízu');
  expect(option('b').checked).toBe(true);
  await click('Potvrdit odpověď');
  expect(option('a').matches(':disabled')).toBe(true);
  expect(document.activeElement?.textContent).toMatch(/Správně.*kmitání/);
  await click('Další otázka');

  await act(async () => root.unmount());
  await render();
  await click('Výuka');
  await click(`Pokračovat · ${lessons[0].title}`);
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 2 z 4',
  );
  for (const [index, id] of ['b', 'c', 'b'].entries()) {
    await act(async () => option(id).click());
    await click('Potvrdit odpověď');
    if (!index)
      expect(document.activeElement?.textContent).toMatch(/Správná odpověď/);
    await click(index === 2 ? 'Zobrazit výsledek' : 'Další otázka');
  }
  expect(container.querySelector('.education-module')?.textContent).toContain(
    'Správně 3 z 4',
  );
  await click('Zopakovat kvíz');
  await click('Zpět na výukovou cestu');
  expect(container.querySelector('progress')?.value).toBe(1);
  await click(`Pokračovat · ${lessons[0].title}`);
  for (const [index, id] of ['a', 'b', 'a', 'a'].entries()) {
    await act(async () => option(id).click());
    await click('Potvrdit odpověď');
    await click(index === 3 ? 'Zobrazit výsledek' : 'Další otázka');
  }
  expect(container.querySelector('.education-module')?.textContent).toContain(
    'Správně 0 z 4. Nejlepší výsledek 3 z 4.',
  );
  await click('Další lekce');
  expect(container.querySelector('#education-lesson-title')?.textContent).toBe(
    lessons[1].title,
  );
});

it('se nedotkne nahrávek ani jiného klíče a reset provede až po potvrzení', async () => {
  window.localStorage.setItem('unrelated', 'zachovat');
  await click('Výuka');
  await click(lessons[0].title);
  await click('Zpět na výukovou cestu');
  await click('Resetovat výukový pokrok');
  await click('Zrušit reset');
  expect(window.localStorage.getItem(PROGRESS_KEY)).toContain('what-is-sound');
  await click('Resetovat výukový pokrok');
  await click('Potvrdit smazání pokroku');
  expect(window.localStorage.getItem(PROGRESS_KEY)).toBeNull();
  expect(window.localStorage.getItem('unrelated')).toBe('zachovat');
  expect(storage.remove).not.toHaveBeenCalled();
});

it('při nedostupném úložišti umožní práci v paměti', async () => {
  vi.spyOn(persistence, 'getItem').mockImplementation(() => {
    throw new Error('denied');
  });
  vi.spyOn(persistence, 'setItem').mockImplementation(() => {
    throw new Error('denied');
  });
  await act(async () => root.unmount());
  await render();
  await click('Výuka');
  expect(
    container.querySelector('.education-module [role=status]')?.textContent,
  ).toContain('této relace');
  await click(lessons[0].title);
  await reachQuiz();
  await click('Spustit kvíz');
  await act(async () => option('b').click());
  await click('Potvrdit odpověď');
  await click('Další otázka');
  await click('Laboratoř');
  await click('Skládání vln');
  await click('Výuka');
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 2 z 4',
  );
  vi.spyOn(persistence, 'removeItem').mockImplementation(() => {
    throw new Error('denied');
  });
  await click('Zpět na výukovou cestu');
  await click('Resetovat výukový pokrok');
  await click('Potvrdit smazání pokroku');
  expect(
    container.querySelector('.education-module [role=alert]')?.textContent,
  ).toContain('nepodařilo vymazat');
  await click('Zrušit reset');
  await click(`Pokračovat · ${lessons[0].title}`);
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 2 z 4',
  );
});

it('ukáže řešený příklad ekvalizace i bez nahrávky a zachová pokus i kvíz', async () => {
  await click('Výuka');
  await click('Jak můžeme změnit zvuk?');
  const example = Array.from(container.querySelectorAll('h3')).find(
    ({ textContent }) => textContent === 'Řešený příklad bez nahrávky',
  )?.parentElement;
  expect(example?.textContent).toContain('přibližně −6 dB');
  expect(example?.textContent).toContain('amplituda klesne asi na polovinu');
  expect(example?.textContent).toContain('blízko 0 dB');
  expect(10 ** (-6 / 20)).toBeCloseTo(0.5);
  await click('Otevřít ekvalizér');
  await click('Zpět k lekci');
  await click('Spustit kvíz');
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 1 z 4',
  );
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
});

it('při neúspěšném výmazu zachová pokrok, vysvětlí chybu a umožní reset zopakovat', async () => {
  const savedProgress = JSON.stringify({
    version: 1,
    lastLesson: lessons[0].id,
    lessons: { [lessons[0].id]: { lastScore: 3, bestScore: 4 } },
  });
  stored.set(PROGRESS_KEY, savedProgress);
  stored.set('unrelated', 'zachovat');
  await act(async () => root.unmount());
  await render();
  await click('Výuka');
  expect(container.querySelector('progress')?.value).toBe(1);

  const remove = vi
    .spyOn(persistence, 'removeItem')
    .mockImplementationOnce(() => {
      throw new Error('denied');
    });
  await click('Resetovat výukový pokrok');
  await click('Potvrdit smazání pokroku');
  expect(
    container.querySelector('.education-module [role=alert]')?.textContent,
  ).toContain('Uložený výukový pokrok se nepodařilo vymazat');
  expect(container.querySelector('progress')?.value).toBe(1);
  expect(stored.get(PROGRESS_KEY)).toBe(savedProgress);

  await click('Potvrdit smazání pokroku');
  expect(remove.mock.calls).toEqual([[PROGRESS_KEY], [PROGRESS_KEY]]);
  expect(container.querySelector('.education-module [role=alert]')).toBeNull();
  expect(container.querySelector('progress')?.value).toBe(0);
  expect(stored.has(PROGRESS_KEY)).toBe(false);
  expect(stored.get('unrelated')).toBe('zachovat');
  expect(storage.remove).not.toHaveBeenCalled();

  await act(async () => root.unmount());
  await render();
  await click('Výuka');
  expect(container.querySelector('progress')?.value).toBe(0);
  expect(stored.has(PROGRESS_KEY)).toBe(false);
});

function chooseAppearance(value: 'dark' | 'light') {
  return act(async () =>
    container
      .querySelector<HTMLInputElement>(
        `input[name=appearance][value=${value}]`,
      )!
      .click(),
  );
}

it('na Přehledu zpřístupní každou laboratoř přímo a první lekci bez autoplay', async () => {
  for (const [index, id] of [
    'physics',
    'recorder',
    'fourier',
    'synthesis',
  ].entries()) {
    const direct = container.querySelectorAll<HTMLButtonElement>(
      '.overview-tools button',
    )[index];
    await act(async () => direct.click());
    expect(
      container.querySelector(`#tab-${id}`)?.getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      container.querySelector('#nav-lab')?.getAttribute('aria-current'),
    ).toBe('page');
    await click('Přehled');
  }
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('.overview .primary-action')!
      .click(),
  );
  expect(container.querySelector('#education-lesson-title')?.textContent).toBe(
    lessons[0].title,
  );
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
});

it('obnoví skutečný pokrok na Přehledu a přepne vzhled bez ztráty rozehraného kvízu', async () => {
  expect(document.documentElement.dataset.theme).toBe('dark');
  await click('Výuka');
  await click(lessons[0].title);
  await reachQuiz();
  await click('Spustit kvíz');
  await act(async () => option('b').click());
  await click('Potvrdit odpověď');
  await click('Další otázka');
  const before = stored.get(PROGRESS_KEY);
  await click('Nastavení');
  await chooseAppearance('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(JSON.parse(stored.get(PREFERENCES_KEY)!)).toEqual({
    version: 1,
    theme: 'light',
  });
  expect(stored.get(PROGRESS_KEY)).toBe(before);
  expect(storage.remove).not.toHaveBeenCalled();
  await click('Přehled');
  expect(container.querySelector('.overview-last')?.textContent).toContain(
    lessons[0].title,
  );
  expect(
    container.querySelector<HTMLProgressElement>('.overview progress')?.value,
  ).toBe(0);
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('.overview .primary-action')!
      .click(),
  );
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 2 z 4',
  );

  await act(async () => root.unmount());
  await render();
  expect(document.documentElement.dataset.theme).toBe('light');
  await click('Nastavení');
  await chooseAppearance('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(JSON.parse(stored.get(PREFERENCES_KEY)!)).toEqual({
    version: 1,
    theme: 'dark',
  });
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
});

it('neplatný vzhled nahradí tmavým a bez úložiště umožní změnu pro běžící relaci', async () => {
  for (const preference of [
    { version: 1, theme: 'auto' },
    { version: 8, theme: 'light' },
  ]) {
    stored.set(PREFERENCES_KEY, JSON.stringify(preference));
    await act(async () => root.unmount());
    await render();
    expect(document.documentElement.dataset.theme).toBe('dark');
  }

  vi.spyOn(persistence, 'getItem').mockImplementation(() => {
    throw new Error('denied');
  });
  vi.spyOn(persistence, 'setItem').mockImplementation(() => {
    throw new Error('denied');
  });
  await act(async () => root.unmount());
  await render();
  expect(document.documentElement.dataset.theme).toBe('dark');
  await click('Nastavení');
  await chooseAppearance('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(
    container.querySelector('.settings [role=status]')?.textContent,
  ).toContain('pro tuto relaci');
});

it('po dokončení všech lekcí nabídne opakování a zachová přímý vstup do laboratoře', async () => {
  stored.set(
    PROGRESS_KEY,
    JSON.stringify({
      version: 1,
      lastLesson: lessons[7].id,
      lessons: Object.fromEntries(
        lessons.map(({ id }) => [id, { lastScore: 4, bestScore: 4 }]),
      ),
    }),
  );
  await act(async () => root.unmount());
  await render();
  expect(
    container.querySelector<HTMLProgressElement>('.overview progress')?.value,
  ).toBe(8);
  expect(
    container.querySelector('.overview .primary-action')?.textContent,
  ).toContain('Zopakovat lekce');
  expect(container.querySelectorAll('.overview-tools button')).toHaveLength(4);
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('.overview .primary-action')!
      .click(),
  );
  expect(container.querySelectorAll('.education-lessons li')).toHaveLength(8);
});

async function setRange(selector: string, value: string) {
  const input = container.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('obnoví skutečný krok z Přehledu a izoluje animaci i nastavení laboratoře', async () => {
  const cancel = vi.fn();
  vi.stubGlobal('cancelAnimationFrame', cancel);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  await click('Laboratoř');
  await setRange('#physics input[type=number]', '400');
  await click('Výuka');
  await click(lessons[0].title);
  await click('Pokračovat →');
  await click('Spustit pohyb');
  cancel.mockClear();
  await click('Pokračovat →');
  expect(cancel).toHaveBeenCalled();
  expect(container.querySelector('#course-step-title')?.textContent).toBe(
    'Rovnovážná poloha a výchylka',
  );
  await click('Ověřit výsledek');
  expect(
    container.querySelector('.course-task [role=status]')?.textContent,
  ).toContain('mimo rovnováhu');
  await setRange('.interactive-lesson input[type=range]', '25');
  await click('Ověřit výsledek');
  expect(
    container.querySelector('.course-task [role=status]')?.textContent,
  ).toContain('Úkol splněn');
  expect(container.querySelector('.course-position p')?.textContent).toContain(
    'Dokončeno 3 z 8',
  );
  await click('Nastavení');
  await chooseAppearance('light');
  await click('Výuka');
  expect(
    container.querySelector<HTMLInputElement>(
      '.interactive-lesson input[type=range]',
    )?.value,
  ).toBe('25');
  expect(
    container.querySelector('.course-task [role=status]')?.textContent,
  ).toContain('Úkol splněn');
  await click('Laboratoř');
  expect(
    container.querySelector<HTMLInputElement>('#physics input[type=number]')
      ?.value,
  ).toBe('400');

  await act(async () => root.unmount());
  await render();
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('.overview .primary-action')!
      .click(),
  );
  expect(container.querySelector('#course-step-title')?.textContent).toBe(
    'Rovnovážná poloha a výchylka',
  );
  expect(container.querySelector('.course-solved')?.textContent).toContain(
    'Úkol už máš splněný',
  );
  expect(container.querySelector('.education-return')).toBeNull();
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
  expect(storage.remove).not.toHaveBeenCalled();
});

it('pokračuje ve starším kvízu bez připsání nových kroků a po chybě zápisu uchová původní záznam', async () => {
  const historical = JSON.stringify({
    version: 1,
    lastLesson: 'what-is-sound',
    lessons: {
      'what-is-sound': {
        lastScore: 2,
        bestScore: 4,
        attempt: {
          questionId: 'sound-oscillation',
          selected: 'a',
          answers: [{ questionId: 'sound-source', optionId: 'b' }],
        },
      },
      'sound-propagation': { lastScore: 4, bestScore: 4 },
    },
  });
  stored.set(PROGRESS_KEY, historical);
  await act(async () => root.unmount());
  await render();
  vi.spyOn(persistence, 'setItem').mockImplementation(() => {
    throw new Error('denied');
  });
  expect(
    container.querySelector<HTMLProgressElement>('.overview progress')?.value,
  ).toBe(2);
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('.overview .primary-action')!
      .click(),
  );
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 2 z 4',
  );
  expect(option('a').checked).toBe(true);
  expect(container.querySelector('.course-position p')?.textContent).toContain(
    'Dokončeno 0 z 8',
  );
  await click('Potvrdit odpověď');
  await click('Další otázka');
  expect(stored.get(PROGRESS_KEY)).toBe(historical);
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 3 z 4',
  );
});
