import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { version } from '../package.json';
import App from '../src/App';

test('zobrazuje verzi a odkaz na nahrávání a čtyři plánované moduly', () => {
  const page = renderToStaticMarkup(<App />);

  expect(page).toContain('<h1>SINE</h1>');
  expect(page).toContain(`Vývojová verze ${version}`);
  const modules = page.match(/<li\b[^>]*>.*?<\/li>/g);
  expect(modules).toHaveLength(5);
  expect(modules?.[0]).toContain('href="#recorder"');
  expect(
    modules?.slice(1).every((module) => module.includes('Plánováno')),
  ).toBe(true);
});
