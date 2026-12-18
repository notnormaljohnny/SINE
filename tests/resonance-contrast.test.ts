import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(
  new URL('../src/styles/resonance.css', import.meta.url),
  'utf8',
);

function luminance(hex: string) {
  const channels = hex.match(/\w{2}/g)!.map((byte) => {
    const value = Number.parseInt(byte, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

it.each([':root', ":root[data-theme='light']"])(
  'udrží kontrast základních kombinací pro %s',
  (theme) => {
    const prefix = `${theme} {`;
    const start = css.indexOf(prefix) + prefix.length;
    const tokens = new Map(
      Array.from(
        css
          .slice(start, css.indexOf('}', start))
          .matchAll(/--([\w-]+):\s*(#[\da-f]{6});/g),
        ([, name, value]) => [name, value],
      ),
    );
    for (const [front, back, minimum] of [
      ['text', 'background', 4.5],
      ['text', 'surface', 4.5],
      ['muted', 'navigation', 4.5],
      ['muted', 'surface', 4.5],
      ['on-accent', 'accent', 4.5],
      ['error', 'surface', 4.5],
      ['warning', 'surface', 4.5],
      ['success', 'surface', 4.5],
      ['plot-text', 'plot', 4.5],
      ['plot-axis', 'plot', 3],
      ['data-1', 'plot', 3],
      ['data-2', 'plot', 3],
      ['data-3', 'plot', 3],
      ['data-4', 'plot', 3],
      ['data-5', 'plot', 3],
      ['data-filtered', 'plot', 3],
      ['focus', 'surface', 3],
      ['control-border', 'field', 3],
    ] as const) {
      const [low, high] = [
        luminance(tokens.get(front)!),
        luminance(tokens.get(back)!),
      ].sort((a, b) => a - b);
      expect(
        (high + 0.05) / (low + 0.05),
        `${front} / ${back}`,
      ).toBeGreaterThanOrEqual(minimum);
    }
  },
);
