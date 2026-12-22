// The browser's sample instrument is shared by all projects. Keep audio data
// separate from Song so edits, history and project exports never duplicate it.
export type UserSample = { midi: number; file: File; id: string };
let opening: Promise<IDBDatabase> | undefined;
function open() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('muscool-samples', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('samples', { keyPath: 'midi' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = undefined;
      reject(request.error);
    };
  }));
}

async function transact<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('samples', mode);
    const result = operation(tx.objectStore('samples'));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const sampleStore = {
  list: () => transact<UserSample[]>('readonly', (store) => store.getAll()),
  add: (sample: UserSample) => transact('readwrite', (store) => store.add(sample)),
  remove: (midi: number) => transact('readwrite', (store) => store.delete(midi)),
};
