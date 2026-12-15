export const MAX_RECORDING_SECONDS = 10;

export interface PcmSignal {
  readonly sampleRate: number;
  readonly channelCount: number;
  readonly frameCount: number;
  readonly duration: number;
  readonly channels: readonly Float32Array[];
  readonly source: 'microphone' | 'synthesis';
}

export function microphonePcm(buffer: AudioBuffer): PcmSignal {
  const { sampleRate, numberOfChannels: channelCount, length } = buffer;
  const frameCount = Math.min(
    length,
    Math.floor(MAX_RECORDING_SECONDS * sampleRate),
  );

  if (
    !Number.isFinite(sampleRate) ||
    !Number.isInteger(frameCount) ||
    frameCount < 1 ||
    !Number.isInteger(channelCount) ||
    channelCount < 1
  ) {
    throw new Error(
      'Záznam neobsahuje platné zvukové vzorky. Zkuste nahrávat znovu.',
    );
  }

  const mono = new Float32Array(frameCount);
  for (let index = 0; index < channelCount; index++) {
    const samples = buffer.getChannelData(index).subarray(0, frameCount);
    if (samples.length !== frameCount || !samples.every(Number.isFinite)) {
      throw new Error(
        'Záznam obsahuje neplatné vzorky. Zkuste nahrávat znovu.',
      );
    }
    for (let frame = 0; frame < frameCount; frame++) {
      mono[frame] += samples[frame] / channelCount;
    }
  }

  return monoPcm(mono, sampleRate);
}

export function monoPcm(
  samples: Float32Array,
  sampleRate: number,
  source: PcmSignal['source'] = 'microphone',
): PcmSignal {
  const frameCount = samples.length;
  if (
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0 ||
    !frameCount ||
    frameCount > Math.floor(MAX_RECORDING_SECONDS * sampleRate) ||
    !samples.every(Number.isFinite)
  ) {
    throw new Error('Záznam neobsahuje platné zvukové vzorky.');
  }
  return {
    sampleRate,
    channelCount: 1,
    frameCount,
    duration: frameCount / sampleRate,
    channels: [samples],
    source,
  };
}
