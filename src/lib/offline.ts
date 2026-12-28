'use client';

import { useEffect, useState } from 'react';
import { isNativeApp } from './native';

/* "Save Offline" for notes inside the Android app.
   The PDF is kept in the app's own storage (Cache Storage, same cache name as public/sw.js);
   the list of saved notes is kept in localStorage. Nothing is written to the phone's file manager. */

const FILES = 'novix-offline-files-v1';
const LIST_KEY = 'novix.offline.list';
const EVT = 'novix:offline';

export type SavedNote = { url: string; title: string; group: string; sizeBytes: number; savedAt: number };

const abs = (url: string) => new URL(url, window.location.origin).href;

export function savedNotes(): SavedNote[] {
  if (typeof window === 'undefined') return [];
  try { const v = JSON.parse(localStorage.getItem(LIST_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

function writeList(list: SavedNote[]) {
  try { localStorage.setItem(LIST_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}

/** Can this phone save notes? (Android app with Cache Storage and a service worker.) */
export const offlineSupported = () =>
  typeof window !== 'undefined' && isNativeApp() && 'caches' in window && 'serviceWorker' in navigator;

export async function saveOffline(n: { url: string; title: string; group: string }) {
  const res = await fetch(n.url, { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not download this file. Check your internet and try again.');
  const blob = await res.blob();
  const cache = await caches.open(FILES);
  await cache.put(abs(n.url), new Response(blob, { headers: { 'Content-Type': 'application/pdf', 'Content-Length': String(blob.size) } }));
  try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
  const list = savedNotes().filter((x) => x.url !== n.url);
  list.unshift({ ...n, sizeBytes: blob.size, savedAt: Date.now() });
  writeList(list);
  // keep the offline page, the reader and the PDF viewer ready for use without internet
  warmOffline();
}

export async function removeOffline(url: string) {
  try { const cache = await caches.open(FILES); await cache.delete(abs(url)); } catch { /* ignore */ }
  writeList(savedNotes().filter((x) => x.url !== url));
}

export async function removeAllOffline() {
  try { await caches.delete(FILES); } catch { /* ignore */ }
  writeList([]);
}

export function warmOffline() {
  navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: 'warm' })).catch(() => undefined);
  import('@/components/pdf-reader').then((m) => m.warmPdfJs()).catch(() => undefined);
}

/** Live list of saved notes (updates when something is saved or deleted). */
export function useSavedNotes() {
  const [list, setList] = useState<SavedNote[]>([]);
  useEffect(() => {
    const read = () => setList(savedNotes());
    read();
    window.addEventListener(EVT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(EVT, read); window.removeEventListener('storage', read); };
  }, []);
  return list;
}

/** Registers public/sw.js inside the Android app only. */
export function registerOfflineWorker() {
  if (!offlineSupported()) return;
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}
