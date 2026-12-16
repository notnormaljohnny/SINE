// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { lessons } from '../src/features/education/lessonCatalog';
import { PROGRESS_KEY } from '../src/features/education/learningProgress';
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
  const match = Array.from(container.querySelectorAll('button')).find(
    (candidate) =>
      !candidate.closest('[hidden]') && candidate.textContent?.trim() === label,
  );
  expect(match, label).toBeTruthy();
  return match!;
}

function click(label: string) {
  return act(async () => button(label).click());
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
    container.querySelector('#tab-physics')?.getAttribute('aria-selected'),
  ).toBe('true');
  expect(button('Simulace').getAttribute('aria-pressed')).toBe('true');
  await click('Výuka');
  expect(container.querySelector('.education-lessons')?.children).toHaveLength(
    8,
  );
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
    await click('Přehled lekcí');
  }
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(AudioContext).not.toHaveBeenCalled();
  expect(storage.save).not.toHaveBeenCalled();
});

it('obnoví výběr i rozpracovanou otázku, vysvětlí chybu a zachová nejlepší skóre', async () => {
  await click('Výuka');
  await click(lessons[0].title);
  await click('Spustit kvíz');
  expect(button('Potvrdit odpověď').disabled).toBe(true);
  await act(async () => option('b').click());
  await click('Zpět k výkladu');
  await click('Otevřít simulaci');
  await click('Zpět k lekci');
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
  await click('Přehled lekcí');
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
  await click('Přehled lekcí');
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
  await click('Výuka');
  expect(
    container.querySelector('.education-module [role=status]')?.textContent,
  ).toContain('této relace');
  await click(lessons[0].title);
  await click('Spustit kvíz');
  await act(async () => option('b').click());
  await click('Potvrdit odpověď');
  await click('Další otázka');
  await click('Skládání vln');
  await click('Fyzika zvuku');
  expect(container.querySelector('#education-quiz-title')?.textContent).toBe(
    'Otázka 2 z 4',
  );
  vi.spyOn(persistence, 'removeItem').mockImplementation(() => {
    throw new Error('denied');
  });
  await click('Přehled lekcí');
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
  const example = Array.from(container.querySelectorAll('h4')).find(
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
