import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { version } from '../package.json';
import App from '../src/App';

test('zobrazuje verzi a funkční navigaci k nahrávání', () => {
  const page = renderToStaticMarkup(<App />);
  expect(page).toContain('<h1>SINE</h1>');
  expect(page).toContain(`Vývojová verze ${version}`);
  expect(page).toContain('href="#recorder"');
  expect(page).toContain('id="recorder"');
  expect(page).not.toContain('Plánováno');
});
