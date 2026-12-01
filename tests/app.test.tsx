import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { version } from '../package.json';
import App from '../src/App';

test('zobrazuje verzi a pět plánovaných modulů bez ovládacích prvků', () => {
  const page = renderToStaticMarkup(<App />);

  expect(page).toContain('<h1>SINE</h1>');
  expect(page).toContain(`Vývojová verze ${version}`);
  const modules = page.match(/<li\b[^>]*>.*?<\/li>/g);
  expect(modules).toHaveLength(5);
  for (const module of modules ?? []) {
    expect(module).toContain('Plánováno');
  }
  expect(page).not.toMatch(/<(button|a|input|select|textarea)\b/);
});
