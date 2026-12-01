import { expect, it } from 'vitest';
import {
  formatDbfs,
  formatFrequency,
  frequencyAt,
  frequencyRatio,
  nearestBin,
  tooltipHorizontal,
  tooltipTop,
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

it('umístí tooltip vpravo u levého okraje a vlevo u pravého okraje', () => {
  const leftEdge = tooltipHorizontal(640, 2, 15);
  expect(leftEdge).toEqual({ left: 25, width: 224, beside: true });
  const rightEdge = tooltipHorizontal(640, 639, 625);
  expect(rightEdge.left + rightEdge.width).toBe(615);
  expect(rightEdge.beside).toBe(true);
  expect(tooltipTop(100, 0, 0, 30, true)).toBe(4);
  expect(tooltipTop(100, 100, 0, 30, true)).toBe(66);
});

it('na úzkém grafu zmenší tooltip nebo ho umístí nad tečku', () => {
  const narrow = tooltipHorizontal(260, 130, 130);
  expect(narrow).toEqual({ left: 140, width: 116, beside: true });
  const compact = tooltipHorizontal(150, 75, 74);
  expect(compact).toEqual({ left: 4, width: 142, beside: false });
  expect(tooltipTop(112, 90, 75, 30, compact.beside)).toBe(35);
});
