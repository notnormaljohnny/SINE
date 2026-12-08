import { afterEach, expect, it, vi } from 'vitest';
import { monoPcm } from '../src/dsp/pcm';
import { recordingStorage } from '../src/storage/recordings';

afterEach(() => vi.unstubAllGlobals());

it('čeká na dokončení transakcí, zachovává pořadí a maže jen aktuální nahrávku', async () => {
  const values = new Map<string, unknown>([['other', 'ponechat']]);
  const pendingCommits: (() => void)[] = [];
  const failures: (() => void)[] = [];
  const objectStore = vi.fn();
  const close = vi.fn();
  const database = {
    close,
    transaction: vi.fn(() => {
      const transaction = {
        objectStore,
        oncomplete: () => {},
        onabort: () => {},
        error: null,
      };
      const run = (action: () => unknown) => {
        const request: { result?: unknown } = {};
        pendingCommits.push(() => {
          request.result = action();
          transaction.oncomplete();
        });
        failures.push(() => transaction.onabort());
        return request;
      };
      objectStore.mockReturnValue({
        get: (key: string) => run(() => values.get(key)),
        put: (value: unknown, key: string) =>
          run(() => values.set(key, structuredClone(value))),
        delete: (key: string) => run(() => values.delete(key)),
      });
      return transaction;
    }),
  };
  vi.stubGlobal('indexedDB', {
    open: vi.fn(() => {
      const request = { result: database, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    }),
  });

  const tenSeconds = new Float32Array(480000);
  tenSeconds[0] = 0.25;
  tenSeconds[tenSeconds.length - 1] = -0.5;
  const first = monoPcm(tenSeconds, 48000);
  // Same schema already used by the five-second recorder.
  values.set('current', { samples: Float32Array.of(0.25), sampleRate: 32000 });
  const second = monoPcm(Float32Array.of(0.125), 32000);
  const legacy = recordingStorage.load();
  const save = recordingStorage.save(first);
  const load = recordingStorage.load();
  const replace = recordingStorage.save(second);
  const replaced = recordingStorage.load();
  const remove = recordingStorage.remove();
  const empty = recordingStorage.load();
  async function commit(index: number) {
    await vi.waitFor(() => expect(pendingCommits).toHaveLength(index + 1));
    expect(close).toHaveBeenCalledTimes(index);
    pendingCommits[index]();
  }
  await commit(0);
  expect(await legacy).toEqual(monoPcm(Float32Array.of(0.25), 32000));
  await commit(1);
  await save;
  expect(values.get('current')).toEqual({
    samples: first.channels[0],
    sampleRate: 48000,
  });
  await commit(2);
  expect(await load).toEqual(first);
  await commit(3);
  await replace;
  await commit(4);
  expect(await replaced).toEqual(second);
  await commit(5);
  await remove;
  await commit(6);
  expect(await empty).toBeUndefined();
  expect(values).toEqual(new Map([['other', 'ponechat']]));

  const broken = expect(recordingStorage.save(first)).rejects.toThrow(
    'zrušena',
  );
  await vi.waitFor(() => expect(failures).toHaveLength(8));
  failures[7]();
  await broken;
  const recovered = recordingStorage.load();
  await commit(8);
  expect(await recovered).toBeUndefined();
});

it('vrací chybu při nedostupnosti IndexedDB', async () => {
  vi.stubGlobal('indexedDB', undefined);
  await expect(recordingStorage.load()).rejects.toThrow();
});
