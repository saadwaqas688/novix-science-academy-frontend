/* Tracks requests to the backend (hosted on Render, which sleeps when idle and needs time to wake up).
   The wake-up screen reads this to show how long the oldest request has really been waiting. */

type Listener = () => void;
const pending = new Map<number, number>(); // request id -> start time (ms)
const listeners = new Set<Listener>();
let nextId = 1;

const emit = () => listeners.forEach((l) => l());

export const serverStatus = {
  start(): number { const id = nextId++; pending.set(id, Date.now()); emit(); return id; },
  end(id: number) { if (pending.delete(id)) emit(); },
  /** Start time of the oldest request still waiting, or null. */
  oldest(): number | null { let m: number | null = null; for (const t of pending.values()) if (m === null || t < m) m = t; return m; },
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; },
};

/** Status codes Render's proxy returns while the server is still starting. */
export const isWakeStatus = (s: number) => s === 502 || s === 503 || s === 504;
