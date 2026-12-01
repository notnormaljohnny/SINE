import { afterEach, expect, it, vi } from 'vitest';
import { openMicrophone } from '../src/audio/microphone';

function setup() {
  const stream = { getTracks: () => [] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('AudioContext', class {});
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia,
      getSupportedConstraints: () => ({
        autoGainControl: true,
        echoCancellation: true,
      }),
    },
  });
  return { stream, getUserMedia };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const constraints = (mode: 'exact' | 'ideal') => ({
  audio: {
    channelCount: { ideal: 1 },
    autoGainControl: { [mode]: false },
    echoCancellation: { [mode]: false },
  },
  video: false,
});

it('žádá přísné vypnutí jen u podporovaných voleb', async () => {
  const { stream, getUserMedia } = setup();
  expect(await openMicrophone(new AbortController().signal, true)).toBe(stream);
  expect(getUserMedia).toHaveBeenCalledExactlyOnceWith(constraints('exact'));
});

it('při nevyhovujícím nastavení zopakuje žádost s preferencemi', async () => {
  const { getUserMedia } = setup();
  getUserMedia.mockRejectedValueOnce({
    name: 'OverconstrainedError',
    constraint: 'autoGainControl',
  });
  await openMicrophone(new AbortController().signal, true);
  expect(getUserMedia.mock.calls).toEqual([
    [constraints('exact')],
    [constraints('ideal')],
  ]);
});

it('po zamítnutí oprávnění žádost neopakuje', async () => {
  const { getUserMedia } = setup();
  getUserMedia.mockRejectedValueOnce({ name: 'NotAllowedError' });
  await expect(
    openMicrophone(new AbortController().signal, true),
  ).rejects.toThrow('zamítnut');
  expect(getUserMedia).toHaveBeenCalledOnce();
});
