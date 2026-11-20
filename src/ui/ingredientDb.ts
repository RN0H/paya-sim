/**
 * My ingredients in IndexedDB: kept in this browser only, never sent
 * anywhere. Every call is wrapped so a browser that blocks storage (private
 * mode, storage turned off, a quota error) still works: the panel falls back
 * to a store that lasts as long as the page, and says so.
 */
import { memoryStore, sortNewestFirst, type IngredientStore, type StoredIngredient } from "./myIngredientsModel";

const DB_NAME = "paya";
const DB_VERSION = 1;
const STORE = "ingredients";

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "id" });
    };
    r.onsuccess = () => {
      // Let a newer version of the page (another tab) upgrade the database instead of waiting on this one.
      r.result.onversionchange = () => r.result.close();
      resolve(r.result);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error("blocked"));
  });
}

/** Rows read back from storage are checked: storage can be edited by hand or by an older version. */
function isStored(x: unknown): x is StoredIngredient {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    (o.kind === "stl" || o.kind === "mjcf") &&
    typeof o.license === "string" &&
    typeof o.mass === "number" &&
    typeof o.text === "string" &&
    typeof o.addedAt === "number" &&
    (o.material === undefined || typeof o.material === "string") &&
    (o.url === undefined || typeof o.url === "string")
  );
}

/** The IndexedDB store, or a page-lifetime store if this browser won't keep data. */
export async function openIngredientStore(): Promise<IngredientStore> {
  let db: IDBDatabase;
  try {
    if (typeof indexedDB === "undefined") return memoryStore(false);
    db = await openDb();
  } catch {
    return memoryStore(false);
  }
  const tx = (mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE);
  const done = (t: IDBTransaction) =>
    new Promise<void>((resolve, reject) => {
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  return {
    lasting: true,
    async list() {
      try {
        const rows: unknown[] = await request(tx("readonly").getAll());
        return sortNewestFirst(rows.filter(isStored));
      } catch {
        return [];
      }
    },
    async put(item) {
      try {
        const store = tx("readwrite");
        store.put(item);
        await done(store.transaction);
        return true;
      } catch {
        return false;
      }
    },
    async remove(id) {
      try {
        const store = tx("readwrite");
        store.delete(id);
        await done(store.transaction);
        return true;
      } catch {
        return false;
      }
    },
  };
}
