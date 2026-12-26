import { useEffect, useState } from "react";

export function readSetting<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw) ?? fallback;
  } catch {
    // Restore other settings even if this entry is unreadable.
    return fallback;
  }
}

export function saveSetting(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeSetting(key: string) {
  try {
    localStorage.removeItem(key);
  } catch { /* Storage may be disabled. */ }
}

// Keep one current value per setting. Images have their own database and
// credentials never go through this store.
type Entry = { key: string; updatedAt: number; value: unknown };
const entries = new Map<string, Entry>();
const changes = new EventTarget();
let database: IDBDatabase | undefined;
let opening: Promise<IDBDatabase> | undefined;

function openSettings() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("creator-studio-settings", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("settings", { keyPath: "key" });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const disconnect = () => {
          if (database === db) {
            database = undefined;
            opening = undefined;
          }
        };
        database = db;
        db.onversionchange = () => { db.close(); disconnect(); };
        db.onclose = disconnect;
        resolve(db);
      };
    });
  }
  return opening;
}

function latest(key: string): Entry {
  const cached = entries.get(key);
  const local = readSetting<unknown>(key, null);
  // Values saved by the previous version are plain JSON.
  if (local && typeof local === "object" && "updatedAt" in local &&
      typeof local.updatedAt === "number" && "value" in local && "key" in local && local.key === key) {
    if (!cached || local.updatedAt > cached.updatedAt) return { key, updatedAt: local.updatedAt, value: local.value };
  }
  return cached ?? { key, updatedAt: 0, value: local };
}

export function readStudioValue<T>(key: string, fallback: T): T {
  return (latest(key).value as T | null) ?? fallback;
}

export function readStudioEntry(key: string) {
  return latest(key);
}

function backUp(db: IDBDatabase, entry: Entry) {
  if (entries.get(entry.key) !== entry) return;
  try {
    const store = db.transaction("settings", "readwrite").objectStore("settings");
    const previous = store.get(entry.key);
    previous.onsuccess = () => {
      if (!previous.result || previous.result.updatedAt < entry.updatedAt) store.put(entry);
    };
  } catch {
    // A mobile browser can close a connection while the page is suspended.
    opening = undefined;
    database = undefined;
  }
}

export function saveStudioValue(key: string, value: unknown) {
  const entry = { key, updatedAt: Math.max(Date.now(), latest(key).updatedAt + 1), value };
  entries.set(key, entry);
  // Write immediately, even when the app goes into the background mid-edit.
  const saved = saveSetting(key, entry);
  if (database) backUp(database, entry);
  else void openSettings().then(db => backUp(db, entry)).catch(() => { opening = undefined; });
  return saved;
}

function localKeys() {
  try {
    return Object.keys(localStorage).filter(key => key.startsWith("creator-studio-") &&
      !/^creator-studio-(image-uploads-|card-images-|cleared-videos|saved-text-)/.test(key));
  } catch {
    return [];
  }
}

async function restoreSettings() {
  try {
    const db = await openSettings();
    const request = db.transaction("settings").objectStore("settings").getAll();
    request.onsuccess = () => {
      const saved = new Map<string, Entry>();
      for (const entry of request.result as Entry[]) saved.set(entry.key, entry);
      // Also back up values from earlier releases before the user edits again.
      const keys = new Set([...saved.keys(), ...localKeys(), ...entries.keys()]);
      for (const key of keys) {
        const entry = saved.get(key);
        const current = latest(key);
        if (entry && (current.value == null || entry.updatedAt > current.updatedAt)) {
          entries.set(entry.key, entry);
          saveSetting(entry.key, entry);
          changes.dispatchEvent(new Event(entry.key));
        } else if (current.value != null && (!entry || current.updatedAt > entry.updatedAt)) {
          entries.set(key, current);
          backUp(db, current);
        }
      }
    };
  } catch {
    opening = undefined;
  }
}

export function useStudioStorage() {
  useEffect(() => {
    function resume() {
      if (!document.hidden) void restoreSettings();
    }
    void restoreSettings();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, []);
}

export function watchStudioValue(key: string, refresh: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === key) refresh(); };
  const onVisible = () => { if (!document.hidden) refresh(); };
  changes.addEventListener(key, refresh);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    changes.removeEventListener(key, refresh);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useStudioValue<T>(key: string, fallback: T) {
  const [value, setValue] = useState(() => readStudioValue(key, fallback));
  useEffect(() => {
    const refresh = () => setValue(current => readStudioValue(key, current));
    return watchStudioValue(key, refresh);
  }, [key]);
  function update(next: T | ((current: T) => T)) {
    const result = typeof next === "function" ? (next as (current: T) => T)(readStudioValue(key, value)) : next;
    saveStudioValue(key, result);
    setValue(result);
  }
  return [value, update] as const;
}
