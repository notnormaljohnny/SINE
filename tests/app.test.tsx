import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { version } from '../package.json';
import App from '../src/App';

test('zobrazuje verzi a funkční navigaci k nahrávání', () => {
  const page = renderToStaticMarkup(<App />);
  expect(page).toContain('id="overview-title" tabindex="-1">Přehled</h1>');
  expect(page).toContain('<span>SINE</span>');
  expect(page).toContain(`Vývojová verze ${version}`);
  expect(page).toContain('aria-controls="physics"');
  expect(page).toContain('aria-controls="recorder"');
  expect(page).toContain('aria-controls="fourier"');
  expect(page).toContain('aria-controls="synthesis"');
  expect(page).not.toContain('aria-controls="equalizer"');
  expect(page).toContain('id="recorder"');
  expect(page).not.toContain('Plánováno');
});
