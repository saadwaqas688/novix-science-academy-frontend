'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Server } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { serverStatus } from '@/lib/server-status';

const SHOW_AFTER_MS = 2500; // a normal request finishes before this; slower means the server is waking up

/**
 * Full-screen "server is starting" card. The seconds shown are the real time the oldest request has
 * been waiting; the card closes the moment the server answers. It also stops repeated taps while waiting.
 */
export function ServerWakeOverlay() {
  const [now, setNow] = useState(() => Date.now());
  const [oldest, setOldest] = useState<number | null>(null);
  const [healthy, setHealthy] = useState(false);
  const [done, setDone] = useState<number | null>(null); // seconds it took, shown briefly
  const shownFrom = useRef<number | null>(null);

  useEffect(() => {
    const read = () => setOldest(serverStatus.oldest());
    read(); // requests may have started before this mounted
    return serverStatus.subscribe(read);
  }, []);

  const waiting = oldest !== null && now - oldest >= SHOW_AFTER_MS && (typeof navigator === 'undefined' || navigator.onLine !== false);
  const visible = waiting || done !== null;

  // tick every 250 ms only while a request is pending or the card is open
  useEffect(() => {
    if (oldest === null && done === null) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [oldest, done]);

  // remember when the wait began; when it ends, show "ready" for a moment
  useEffect(() => {
    if (waiting && oldest !== null) { if (shownFrom.current === null) shownFrom.current = oldest; return; }
    if (!waiting && shownFrom.current !== null && oldest === null) {
      setDone(Math.max(1, Math.round((Date.now() - shownFrom.current) / 1000)));
      shownFrom.current = null; setHealthy(false);
    }
  }, [waiting, oldest]);

  useEffect(() => {
    if (done === null) return;
    const t = window.setTimeout(() => setDone(null), 1100);
    return () => window.clearTimeout(t);
  }, [done]);

  // while waiting, ask the server directly whether it is up yet
  useEffect(() => {
    if (!waiting) return;
    let stop = false;
    const ping = async () => {
      try { const r = await fetch(`${API_URL}/health`, { cache: 'no-store' }); if (!stop && r.ok) setHealthy(true); } catch { /* still starting */ }
    };
    ping();
    const t = window.setInterval(ping, 3000);
    return () => { stop = true; window.clearInterval(t); };
  }, [waiting]);

  if (!visible) return null;

  const secs = done ?? Math.floor((now - (shownFrom.current ?? oldest ?? now)) / 1000);
  // the bar follows real elapsed time (most wake-ups take 30-60 s) and fills completely when the server answers
  const pct = done !== null ? 100 : Math.min(95, Math.round(100 * (1 - Math.exp(-secs / 22))));
  const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');

  return (
    <div
      role="alertdialog" aria-live="polite" aria-label="Server is starting"
      className="fixed inset-0 z-[100] grid place-items-center bg-background/60 p-5 backdrop-blur-sm"
    >
      <div className="glass w-full max-w-sm rounded-3xl border border-border p-6 text-center shadow-soft">
        {done !== null ? (
          <>
            <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
            <h2 className="mt-3 font-display text-lg font-extrabold">Ready!</h2>
            <p className="mt-1 text-sm text-muted-foreground">Server started in {done} second{done > 1 ? 's' : ''}.</p>
          </>
        ) : (
          <>
            <div className="relative mx-auto grid size-16 place-items-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand-ink/15" />
              <span className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand-ink to-teal-600 text-white"><Server className="size-7" /></span>
            </div>
            <h2 className="mt-4 font-display text-lg font-extrabold">{healthy ? 'Almost ready…' : 'Server is waking up…'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {healthy ? 'The server is up. Loading your page now.' : 'It sleeps when nobody uses it for a while. This usually takes 30–60 seconds.'}
            </p>
            <div className="mt-5 font-mono text-4xl font-extrabold tabular-nums text-brand-ink">{mm}:{ss}</div>
            <div className="mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">waiting time</div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-gradient-to-r from-brand-ink to-teal-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-4 text-xs font-semibold text-amber-700">Please wait. No need to tap again; the page opens by itself.</p>
          </>
        )}
      </div>
    </div>
  );
}
