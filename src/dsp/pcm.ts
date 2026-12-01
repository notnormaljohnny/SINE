export const MAX_RECORDING_SECONDS = 5;

export interface PcmSignal {
  readonly sampleRate: number;
  readonly channelCount: number;
  readonly frameCount: number;
  readonly duration: number;
  readonly channels: readonly Float32Array[];
  readonly source: 'microphone';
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

  return {
    sampleRate,
    channelCount: 1,
    frameCount,
    duration: frameCount / sampleRate,
    channels: [mono],
    source: 'microphone',
  };
}
