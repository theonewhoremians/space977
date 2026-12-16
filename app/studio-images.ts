import { useEffect, useRef, useState } from "react";
import { readSetting, removeSetting, saveSetting } from "./studio-storage";

const uploadsKey = "creator-studio-image-uploads-v1";
const cardsKey = "creator-studio-card-images-v1";
const videoPrefix = "video-";
const clearedKey = "creator-studio-cleared-videos";
type Images = Record<string, string>;

function openImages() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("creator-studio-images", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function withImages(mode: IDBTransactionMode, run: (store: IDBObjectStore) => void) {
  const db = await openImages();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("images", mode);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve();
      run(tx.objectStore("images"));
    });
  } finally {
    db.close();
  }
}

async function previewBlob(file: File): Promise<Blob> {
  if (file.size < 256 * 1024 || typeof createImageBitmap !== "function") return file;
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
    if (ratio === 1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const resized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.93));
    return resized && resized.size < file.size ? resized : file;
  } finally {
    image.close();
  }
}

async function imageSource(file: File) {
  const blob = await previewBlob(file).catch(() => file);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function withoutVideos(images: Images) {
  return Object.fromEntries(Object.entries(images).filter(([key]) => !key.startsWith(videoPrefix)));
}

// Read the previous storage format, also used if IndexedDB is unavailable.
function readLocalImages() {
  const images: Images = {};
  const cards = readSetting<string[]>(cardsKey, []);
  if (Array.isArray(cards)) cards.forEach((src, index) => {
    if (typeof src === "string" && src.startsWith("data:image/")) images[videoPrefix + index] = src;
  });
  for (const [key, src] of Object.entries(readSetting<Images>(uploadsKey, {}))) {
    if (typeof src === "string" && src.startsWith("data:image/")) images[key] = src;
  }
  return images;
}

// Each slot has a single record. Also move any local entries into the same
// transaction, so an earlier fallback can never replace a more recent upload.
async function commitImages(images: Images, clearVideos: boolean) {
  const clear = clearVideos || readSetting(clearedKey, false);
  try {
    await withImages("readwrite", store => {
      if (clear) store.delete(IDBKeyRange.bound(videoPrefix, videoPrefix + "\uffff"));
      for (const [key, src] of Object.entries(images)) store.put(src, key);
    });
  } catch {
    if (clear) saveSetting(clearedKey, true);
    if (saveSetting(uploadsKey, images)) removeSetting(cardsKey);
    return;
  }
  removeSetting(cardsKey);
  removeSetting(uploadsKey);
  removeSetting(clearedKey);
}

async function loadImages() {
  const saved: Images = {};
  try {
    await withImages("readonly", store => {
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        saved[String(cursor.key)] = cursor.value;
        cursor.continue();
      };
    });
  } catch {
    return readLocalImages();
  }
  const local = readLocalImages();
  const clear = readSetting(clearedKey, false);
  if (clear || Object.keys(local).length) await commitImages(local, clear);
  return { ...(clear ? withoutVideos(saved) : saved), ...local };
}

export function useStudioImages() {
  const [images, setImages] = useState<Images>({});
  const pending = useRef(new Map<string, File>());
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    queue.current = loadImages().then(restored => {
      if (active) setImages(restored);
    });
    return () => { active = false; };
  }, []);

  async function updateImage(key: string, file: File) {
    pending.current.set(key, file);
    const src = await imageSource(file).catch(() => null);
    if (pending.current.get(key) !== file) return;
    if (!src) {
      pending.current.delete(key);
      return;
    }
    queue.current = queue.current.then(async () => {
      if (pending.current.get(key) !== file) return;
      await commitImages({ ...readLocalImages(), [key]: src }, false);
      if (pending.current.get(key) !== file) return;
      pending.current.delete(key);
      setImages(current => ({ ...current, [key]: src }));
    });
  }

  function clearVideoImages() {
    for (const key of pending.current.keys()) if (key.startsWith(videoPrefix)) pending.current.delete(key);
    queue.current = queue.current.then(async () => {
      await commitImages(withoutVideos(readLocalImages()), true);
      setImages(withoutVideos);
    });
  }

  return { images, updateImage, clearVideoImages };
}
