import { useRef, useState } from "react";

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

// Studio mounts in the browser after the device session has been checked.
// Write in the event handler so a suspended tab doesn't have to run a timer.
export function useStudioValue<T>(key: string, fallback: T) {
  const [value, setValue] = useState(() => readSetting(key, fallback));
  const latest = useRef(value);
  function update(next: T | ((current: T) => T)) {
    const result = typeof next === "function" ? (next as (current: T) => T)(latest.current) : next;
    latest.current = result;
    saveSetting(key, result);
    setValue(result);
  }
  return [value, update] as const;
}
