import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { monoPcm } from '../src/dsp/pcm';
import {
  amplitudeScale,
  createPcmEnvelope,
} from '../src/features/recorder/waveformData';

type Processor = {
  process(inputs: Float32Array[][]): boolean;
  port: { onmessage: () => void };
};

function worklet(limit: number, batchSize: number) {
  const messages: (Float32Array | 'done')[] = [];
  let ProcessorClass!: new (options: {
    processorOptions: { limit: number; batchSize: number };
  }) => Processor;
  runInNewContext(
    readFileSync(new URL('../public/pcm-recorder.js', import.meta.url), 'utf8'),
    {
      AudioWorkletProcessor: class {
        port = {
          postMessage: (data: Float32Array | 'done') => messages.push(data),
        };
      },
      registerProcessor: (name: string, processor: typeof ProcessorClass) => {
        expect(name).toBe('sine-pcm-recorder');
        ProcessorClass = processor;
      },
    },
  );
  const processor = new ProcessorClass({
    processorOptions: { limit, batchSize },
  });
  return { processor, messages };
}

it('počítá pouze skutečné snímky a skončí přesně po deseti sekundách PCM', () => {
  const rate = 32000;
  const { processor, messages } = worklet(10 * rate, 1700);
  expect(processor.process([[]])).toBe(true);
  const a = new Float32Array(137).fill(0.25);
  const b = new Float32Array(137).fill(-0.5);
  for (let frame = 0; frame < 10 * rate; frame += a.length) {
    expect(processor.process([[a, b]])).toBe(frame + a.length < 10 * rate);
  }
  expect(messages.at(-1)).toBe('done');
  const chunks = messages.filter((value) => value !== 'done');
  expect(chunks.reduce((total, chunk) => total + chunk.length, 0)).toBe(
    10 * rate,
  );
  expect(
    chunks.every((chunk) => chunk.every((sample) => sample === -0.125)),
  ).toBe(true);
  expect(monoPcm(new Float32Array(10 * rate), rate).duration).toBe(10);
  expect(() => monoPcm(new Float32Array(10 * rate + 1), rate)).toThrow();
});

it('ruční stop předá poslední neúplný blok bez doplnění ticha', () => {
  const { processor, messages } = worklet(100, 8);
  processor.process([[Float32Array.of(0.1, 0.2, 0.3)]]);
  processor.port.onmessage();
  expect(
    messages.map((data) => (data === 'done' ? data : Array.from(data))),
  ).toEqual([Array.from(Float32Array.of(0.1, 0.2, 0.3)), 'done']);
  expect(processor.process([[Float32Array.of(0.5)]])).toBe(false);
  expect(monoPcm(Float32Array.of(0.1, 0.2, 0.3), 10).duration).toBe(0.3);
});

it('mapuje PCM na postupně vyplňovanou časovou osu a zachovává špičky', () => {
  const input = new Float32Array(500);
  input.set([0.01, -0.02], 8);
  input[298] = 0.04;
  const envelope = createPcmEnvelope(500, 250);
  envelope.append(input, 100);
  expect(envelope.filled).toBe(50);
  expect(envelope.minimum[4]).toBe(input[9]);
  expect(envelope.maximum[4]).toBe(input[8]);
  input[8] = 0.9; // Previously consumed samples must not be scanned again.
  envelope.append(input, 300);
  expect(envelope.filled).toBe(150);
  expect(envelope.maximum[4]).toBeCloseTo(0.01);
  expect(envelope.maximum[149]).toBe(input[298]);
  envelope.append(input, 500);
  expect(envelope.filled).toBe(250);
  expect(envelope.scale).toBe(input[298]);
});

it('použije kladné spodní měřítko pro ticho i velmi slabý šum', () => {
  expect(amplitudeScale([])).toBe(0.001);
  expect(amplitudeScale([{ min: 0, max: 0 }])).toBe(0.001);
  expect(amplitudeScale([{ min: -0.00001, max: 0.00001 }])).toBe(0.001);
  expect(amplitudeScale([{ min: -0.012, max: 0.005 }])).toBe(0.012);
});
