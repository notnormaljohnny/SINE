import {
  availableBands,
  BANDS,
  EQ_FILTERS,
  limitSample,
  outputGain,
  PASS_Q_DB,
  type EqSettings,
} from '../dsp/equalizer';
import { FFT_SIZE } from '../dsp/spectrum';

const TRANSITION = 0.008;
const limiterCurve = Float32Array.from({ length: 2049 }, (_, i) =>
  limitSample(i / 1024 - 1),
);

export type EqualizerTaps = {
  sampleRate: number;
  read: (
    original: Float32Array<ArrayBuffer>,
    filtered: Float32Array<ArrayBuffer>,
  ) => void;
};

export function createPlaybackEqualizer(
  context: AudioContext,
  initial: EqSettings,
) {
  const sampleRate = context.sampleRate;
  const input = context.createAnalyser();
  const output = context.createAnalyser();
  input.fftSize = output.fftSize = FFT_SIZE;
  const bypass = context.createGain();
  const headroom = context.createGain();
  const limiter = context.createWaveShaper();
  limiter.curve = limiterCurve;
  const wet = context.createGain();

  let upstream: AudioNode = input;
  const stages = BANDS.map((band) => {
    const filter = context.createBiquadFilter();
    filter.type = EQ_FILTERS[band].type;
    filter.Q.value = band === 1 ? 1 : PASS_Q_DB;
    const direct = context.createGain();
    const filtered = context.createGain();
    const sum = context.createGain();
    upstream.connect(filter);
    upstream.connect(direct);
    filter.connect(filtered);
    direct.connect(sum);
    filtered.connect(sum);
    upstream = sum;
    return { filter, direct, filtered, sum };
  });
  upstream.connect(headroom);
  headroom.connect(limiter);
  limiter.connect(wet);
  wet.connect(output);
  input.connect(bypass);
  bypass.connect(output);
  output.connect(context.destination);

  const targets = new Map<AudioParam, number>();
  function update(settings: EqSettings, immediate = false) {
    function apply(param: AudioParam, next: number) {
      if (!immediate && targets.get(param) === next) return;
      targets.set(param, next);
      if (immediate) {
        param.cancelScheduledValues(context.currentTime);
        param.setValueAtTime(next, context.currentTime);
      } else {
        // Keep only current and upcoming automation, so handling a long drag
        // does not append indefinitely to the audio timeline.
        if (typeof param.cancelAndHoldAtTime === 'function')
          param.cancelAndHoldAtTime(context.currentTime);
        else param.cancelScheduledValues(context.currentTime);
        param.setTargetAtTime(next, context.currentTime, TRANSITION);
      }
    }

    const effective = availableBands(settings, sampleRate);
    for (const band of BANDS) {
      const { filter, direct, filtered } = stages[band];
      const { hz, on } = effective[band];
      apply(filter.frequency, hz);
      if (band === 1) apply(filter.gain, settings.gain);
      apply(filtered.gain, Number(on));
      apply(direct.gain, Number(!on));
    }
    const active = effective.some(({ on }) => on);
    apply(headroom.gain, outputGain(settings, sampleRate));
    apply(bypass.gain, Number(!active));
    apply(wet.gain, Number(active));
  }

  update(initial, true);
  const taps: EqualizerTaps = {
    sampleRate,
    read(original, filtered) {
      input.getFloatTimeDomainData(original);
      output.getFloatTimeDomainData(filtered);
    },
  };
  return {
    input,
    taps,
    update,
    close() {
      for (const node of [input, output, bypass, headroom, limiter, wet])
        node.disconnect();
      for (const { filter, direct, filtered, sum } of stages)
        for (const node of [filter, direct, filtered, sum]) node.disconnect();
    },
  };
}
