import { microphonePcm } from '../dsp/pcm';

const mimeTypes = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];
const maxEncodedBytes = 8 * 1024 * 1024;
let requestingMicrophone = false;

function release(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

const processingOptions = [
  'autoGainControl',
  'noiseSuppression',
  'echoCancellation',
] as const;

function errorName(error: unknown) {
  return error && typeof error === 'object' && 'name' in error
    ? error.name
    : undefined;
}

function microphoneConstraints(
  supported: MediaTrackSupportedConstraints | undefined,
  strict: boolean,
): MediaTrackConstraints {
  const constraints: MediaTrackConstraints = { channelCount: { ideal: 1 } };
  for (const option of processingOptions) {
    if (!supported || supported[option]) {
      constraints[option] =
        strict && supported ? { exact: false } : { ideal: false };
    }
  }
  return constraints;
}

function accessError(error: unknown): Error {
  const name = errorName(error);
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new Error(
      'Přístup k mikrofonu byl zamítnut. Povolte jej v nastavení webu a zkuste znovu.',
    );
  }
  if (name === 'NotFoundError') {
    return new Error(
      'Mikrofon nebyl nalezen. Připojte mikrofon a zkuste znovu.',
    );
  }
  return new Error(
    'Mikrofon se nepodařilo otevřít. Zkontrolujte připojení a zda jej nepoužívá jiná aplikace.',
  );
}

export async function openMicrophone(signal: AbortSignal, directPcm = false) {
  if (!globalThis.isSecureContext) {
    throw new Error('Mikrofon vyžaduje HTTPS nebo místní adresu localhost.');
  }
  if (
    !navigator.mediaDevices?.getUserMedia ||
    (!directPcm && typeof MediaRecorder !== 'function') ||
    typeof AudioContext !== 'function'
  ) {
    throw new Error(
      'Tento prohlížeč nepodporuje potřebná zvuková rozhraní. Zkuste jiný prohlížeč.',
    );
  }

  if (requestingMicrophone) {
    throw new Error(
      'Prohlížeč stále čeká na odpověď k předchozí žádosti o mikrofon. Dokončete ji a zkuste znovu.',
    );
  }

  let stream: MediaStream;
  requestingMicrophone = true;
  try {
    const devices = navigator.mediaDevices;
    const supported = devices.getSupportedConstraints?.();
    try {
      stream = await devices.getUserMedia({
        audio: microphoneConstraints(supported, true),
        video: false,
      });
    } catch (error) {
      // Preserve recording if a recognized setting cannot be disabled on this input.
      if (
        errorName(error) !== 'OverconstrainedError' ||
        !processingOptions.some((option) => supported?.[option])
      )
        throw error;
      signal.throwIfAborted();
      stream = await devices.getUserMedia({
        audio: microphoneConstraints(supported, false),
        video: false,
      });
    }
  } catch (error) {
    throw accessError(error);
  } finally {
    requestingMicrophone = false;
  }
  if (signal.aborted) {
    release(stream);
    signal.throwIfAborted();
  }
  return stream;
}

export function captureMicrophone(
  stream: MediaStream,
  signal: AbortSignal,
  onStart: () => void,
) {
  let recorder: MediaRecorder;
  try {
    const mimeType = mimeTypes.find((type) =>
      MediaRecorder.isTypeSupported?.(type),
    );
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch {
    release(stream);
    throw new Error(
      'Nahrávání se nepodařilo připravit. Zkuste jiný prohlížeč.',
    );
  }

  const tracks = stream.getTracks();
  const chunks: Blob[] = [];
  let size = 0;
  let stopTimeout: ReturnType<typeof setTimeout> | undefined;
  let stopping = false;
  let settled = false;
  let released = false;
  let resolve!: (blob: Blob) => void;
  let reject!: (error: unknown) => void;
  const result = new Promise<Blob>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });

  function releaseTracks() {
    if (released) return;
    released = true;
    for (const track of tracks)
      track.removeEventListener('ended', onInterrupted);
    release(stream);
  }

  function settle(outcome: Blob | Error) {
    if (settled) return;
    settled = true;
    clearTimeout(stopTimeout);
    signal.removeEventListener('abort', onAbort);
    recorder.removeEventListener('dataavailable', onData);
    recorder.removeEventListener('stop', onStop);
    recorder.removeEventListener('start', onStart);
    recorder.removeEventListener('error', onError);
    releaseTracks();
    chunks.length = 0;
    if (outcome instanceof Blob) resolve(outcome);
    else reject(outcome);
  }

  function onData(event: BlobEvent) {
    if (event.data.size === 0) return;
    size += event.data.size;
    if (size > maxEncodedBytes) {
      settle(
        new Error('Záznam překročil paměťový limit. Zkuste kratší nahrávku.'),
      );
      return;
    }
    chunks.push(event.data);
  }

  function onStop() {
    if (!stopping) {
      onInterrupted();
    } else if (size === 0) {
      settle(new Error('Záznam je prázdný. Zkuste nahrávat o něco déle.'));
    } else {
      settle(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type }));
    }
  }

  function onInterrupted() {
    settle(
      new Error(
        'Spojení s mikrofonem se přerušilo. Zkontrolujte zařízení a zkuste znovu.',
      ),
    );
  }

  function onError() {
    settle(new Error('Nahrávání selhalo. Zkuste pořídit nový záznam.'));
  }

  function onAbort() {
    settle(new Error('Nahrávání bylo zrušeno.'));
  }

  function stop() {
    if (stopping || settled) return;
    stopping = true;
    try {
      recorder.stop();
      // Keep input alive until the recorder delivers its final data and stop event.
      stopTimeout = setTimeout(onError, 3000);
    } catch {
      onError();
    }
  }

  recorder.addEventListener('start', onStart, { once: true });
  recorder.addEventListener('dataavailable', onData);
  recorder.addEventListener('stop', onStop);
  recorder.addEventListener('error', onError);
  for (const track of tracks) track.addEventListener('ended', onInterrupted);
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    if (!tracks.length || tracks.some((track) => track.readyState === 'ended'))
      onInterrupted();
    else if (signal.aborted) onAbort();
    else recorder.start(250);
  } catch {
    onError();
  }

  return { result, stop };
}

export async function decodeMicrophone(blob: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  let context: AudioContext | undefined;
  let closed = false;
  const close = () => {
    if (!context || closed) return;
    closed = true;
    if (context.state !== 'closed') void context.close().catch(() => undefined);
  };
  let buffer: AudioBuffer;
  try {
    context = new AudioContext();
    signal.addEventListener('abort', close, { once: true });
    const data = await blob.arrayBuffer();
    signal.throwIfAborted();
    buffer = await context.decodeAudioData(data);
  } catch {
    throw new Error(
      'Prohlížeč nedokázal dekódovat nahrávku. Zkuste jiný prohlížeč nebo pořiďte nový záznam.',
    );
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
  signal.throwIfAborted();
  return microphonePcm(buffer);
}
