export function createLiveWaveform() {
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return;
  }

  // Resume from the click handler, before awaiting microphone permission.
  void context.resume().catch(() => undefined);
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    source?.disconnect();
    analyser?.disconnect();
    if (context.state !== 'closed') void context.close().catch(() => undefined);
  }

  return {
    connect(stream: MediaStream) {
      try {
        if (context.state !== 'running') {
          close();
          return;
        }
        source = context.createMediaStreamSource(stream);
        analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        // No connection to destination, so the microphone is never monitored.
        return analyser;
      } catch {
        close();
        return;
      }
    },
    close,
  };
}
