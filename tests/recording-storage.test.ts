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

  const first = monoPcm(Float32Array.of(0.25, -0.5), 48000);
  const second = monoPcm(Float32Array.of(0.125), 32000);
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
  await save;
  expect(values.get('current')).toEqual({
    samples: first.channels[0],
    sampleRate: 48000,
  });
  await commit(1);
  expect(await load).toEqual(first);
  await commit(2);
  await replace;
  await commit(3);
  expect(await replaced).toEqual(second);
  await commit(4);
  await remove;
  await commit(5);
  expect(await empty).toBeUndefined();
  expect(values).toEqual(new Map([['other', 'ponechat']]));

  const broken = expect(recordingStorage.save(first)).rejects.toThrow(
    'zrušena',
  );
  await vi.waitFor(() => expect(failures).toHaveLength(7));
  failures[6]();
  await broken;
  const recovered = recordingStorage.load();
  await commit(7);
  expect(await recovered).toBeUndefined();
});

it('vrací chybu při nedostupnosti IndexedDB', async () => {
  vi.stubGlobal('indexedDB', undefined);
  await expect(recordingStorage.load()).rejects.toThrow();
});
