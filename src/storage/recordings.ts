import { monoPcm, type PcmSignal } from '../dsp/pcm';

export interface RecordingStorage {
  load(): Promise<PcmSignal | undefined>;
  save(pcm: PcmSignal): Promise<void>;
  remove(): Promise<void>;
}

const storeName = 'recordings';
const key = 'current';

type StoredRecording = { samples: Float32Array; sampleRate: number };

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('sine', 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName))
        request.result.createObjectStore(storeName);
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Databázi používá jiná verze aplikace.'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}

// Keep requests in order even when opening the database or committing a write
// takes time. A failed operation does not prevent subsequent ones.
let pending: Promise<unknown> = Promise.resolve();
function transact<T>(
  mode: IDBTransactionMode,
  request: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const operation = pending.then(async () => {
    const database = await openDatabase();
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(storeName, mode);
        transaction.onabort = () =>
          reject(
            transaction.error ?? new Error('Změna v úložišti byla zrušena.'),
          );
        const result = request(transaction.objectStore(storeName));
        transaction.oncomplete = () => resolve(result.result);
      });
    } finally {
      database.close();
    }
  });
  pending = operation.catch(() => undefined);
  return operation;
}

export const recordingStorage: RecordingStorage = {
  async load() {
    const value: StoredRecording | undefined = await transact(
      'readonly',
      (store) => store.get(key),
    );
    if (value === undefined) return undefined;
    if (!(value.samples instanceof Float32Array))
      throw new Error('Neplatný formát uložené nahrávky.');
    return monoPcm(value.samples, value.sampleRate);
  },
  async save(pcm) {
    await transact('readwrite', (store) =>
      store.put(
        {
          samples: pcm.channels[0],
          sampleRate: pcm.sampleRate,
        } satisfies StoredRecording,
        key,
      ),
    );
  },
  async remove() {
    await transact('readwrite', (store) => store.delete(key));
  },
};
