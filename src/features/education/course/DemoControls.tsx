import { useEffect, useEffectEvent, useState } from 'react';
import {
  usePreviewPlayback,
  type PreviewKind,
} from '../../analyzer/usePreviewPlayback';
import type { PcmSignal } from '../../../dsp/pcm';
import { PracticalTask } from './Experiments';

export const readable = (value: number, precision = 2) =>
  value.toLocaleString('cs-CZ', { maximumFractionDigits: precision });

export function Slider({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  change,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (value: number) => void;
}) {
  return (
    <label className="demo-slider">
      <span>
        {label}{' '}
        <strong>
          {readable(value)} {unit}
        </strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={`${readable(value)} ${unit}`}
        onChange={(event) => change(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function Practice({
  title,
  hint,
  solved,
  onSolved,
  evaluate,
}: {
  title?: string;
  hint: string;
  solved: boolean;
  onSolved: () => void;
  evaluate: () => { passed: boolean; text: string };
}) {
  const [feedback, setFeedback] = useState<ReturnType<typeof evaluate>>();
  if (!title) return null;
  return (
    <PracticalTask
      title={title}
      hint={hint}
      feedback={
        feedback && { ...feedback, text: `Poslední ověření. ${feedback.text}` }
      }
      solved={solved}
      onCheck={() => {
        const result = evaluate();
        setFeedback(result);
        if (result.passed) onSolved();
      }}
    />
  );
}

export function useCoursePlayback(active: boolean) {
  const playback = usePreviewPlayback();
  const stop = useEffectEvent(() => playback.stop());
  useEffect(() => {
    if (!active) stop();
  }, [active]);
  return playback;
}

export function Listen({
  playback,
  entries,
  disabled = false,
  beforePlay,
}: {
  playback: ReturnType<typeof useCoursePlayback>;
  entries: readonly {
    label: string;
    kind: PreviewKind;
    pcm: () => PcmSignal;
  }[];
  disabled?: boolean;
  beforePlay?: () => void;
}) {
  return (
    <div className="recorder-controls course-listen">
      {entries.map(({ label, kind, pcm }) => (
        <button
          key={kind}
          type="button"
          disabled={disabled}
          onClick={() => {
            if (playback.active === kind) {
              playback.stop();
              return;
            }
            beforePlay?.();
            void playback.play(kind, pcm(), { gain: 0.35, loop: false });
          }}
        >
          {playback.active === kind ? 'Zastavit přehrávání' : label}
        </button>
      ))}
      {playback.error && (
        <p role="alert">
          Přehrávání se nepodařilo. Grafy lze používat i bez zvuku.
        </p>
      )}
    </div>
  );
}
