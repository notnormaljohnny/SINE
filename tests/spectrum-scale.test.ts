import { expect, it } from 'vitest';
import {
  formatDbfs,
  formatFrequency,
  frequencyAt,
  frequencyRatio,
  nearestBin,
} from '../src/features/analyzer/spectrumScale';

it('převádí pozici na logaritmickou frekvenci a vybírá nejbližší existující bin', () => {
  const maxHz = 16000;
  expect(frequencyAt(0, maxHz)).toBe(20);
  expect(frequencyAt(1, maxHz)).toBe(maxHz);
  expect(frequencyAt(0.5, maxHz)).toBeCloseTo(Math.sqrt(20 * maxHz));
  expect(frequencyAt(frequencyRatio(440, maxHz), maxHz)).toBeCloseTo(440);
  const spacing = 48000 / 4096;
  expect(nearestBin(440, spacing, 2, 1706)).toBe(38);
  expect(nearestBin(20, spacing, 2, 1706)).toBe(2);
  expect(nearestBin(20000, spacing, 2, 1706)).toBe(1706);
});

it('uvádí Hz nebo kHz s přesností rozteče a formátuje dBFS i ticho', () => {
  expect(formatFrequency(445.3125, 11.71875)).toBe('≈ 450 Hz');
  expect(formatFrequency(1234.5, 11.71875)).toBe('≈ 1,23 kHz');
  expect(formatFrequency(20000)).toBe('20 kHz');
  expect(formatDbfs(1)).toBe('0 dBFS');
  expect(formatDbfs(0.1)).toBe('-20 dBFS');
  expect(formatDbfs(0)).toBe('−∞ dBFS (ticho)');
});
