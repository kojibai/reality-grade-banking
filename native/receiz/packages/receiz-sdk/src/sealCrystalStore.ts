import type { ReceizCarriedProofHistoryHeadV114 } from "./compositeProofTransport.js";

// Local custody only. No coordinate, clock, history or store callback is
// accepted as an issuance option. A head still needs signer and proof admission.
export type SealAppend = Readonly<{
  history: ReceizCarriedProofHistoryHeadV114;
  bundle: Record<string, unknown>;
  signature: string;
}>;
export type SealCrystalStore = Readonly<{
  load(id: string): Promise<SealAppend | null>;
  compareAndSet(id: string, previous: string | null, next: SealAppend): Promise<boolean>;
}>;
const stores = new WeakMap<object, SealCrystalStore>();
export function withSealCrystal<T extends object>(store: T, crystal: SealCrystalStore): T {
  stores.set(store, crystal);
  return store;
}
export function sealCrystalFor(store: object) { return stores.get(store); }

export function indexedSealCrystal(open: () => Promise<IDBDatabase>, name: string, close = false): SealCrystalStore {
  // The app uses inline keys and the SDK uses out-of-line keys. Both keep
  // enrollment intact and commit each immutable node with its head atomically.
  return {
    async load(id) {
      const db = await open();
      try {
        return await new Promise<SealAppend | null>((resolve, reject) => {
          const request = db.transaction(name).objectStore(name).get(id);
          request.onsuccess = () => resolve(request.result?.append ?? null);
          request.onerror = () => reject(request.error);
        });
      } finally { if (close) db.close(); }
    },
    async compareAndSet(id, previous, next) {
      const db = await open();
      try {
        return await new Promise<boolean>((resolve, reject) => {
          const tx = db.transaction(name, "readwrite");
          const store = tx.objectStore(name);
          let accepted = false;
          tx.oncomplete = () => resolve(accepted);
          tx.onabort = () => reject(tx.error);
          const current = store.get(id);
          current.onsuccess = () => {
            if ((current.result?.append?.history?.commitmentDigest ?? null) !== previous) return;
            const key = id + ":" + next.history.commitmentDigest;
            const record = { id: key, append: next };
            const head = { id, append: next };
            if (store.keyPath === null) {
              store.add(record, key);
              store.put(head, id);
            } else {
              store.add(record);
              store.put(head);
            }
            accepted = true;
          };
        });
      } finally { if (close) db.close(); }
    },
  };
}
