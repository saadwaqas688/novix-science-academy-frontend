'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, Loader2, Server } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { serverStatus } from '@/lib/server-status';

const SHOW_AFTER_MS = 2500; // a normal answer comes before this; slower means the server is waking up
const POLL_MS = 2000;

/** What the backend's /api/health says right now. */
type Health = 'unknown' | 'down' | 'db' | 'ok';

async function checkHealth(): Promise<Health> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`${API_URL}/api/health`, { cache: 'no-store', signal: ctl.signal });
    if (r.ok) return 'ok';
    if (r.status === 404) return 'ok'; // older backend without this endpoint: it answered, so it is up
    const j = await r.json().catch(() => null);
    return j?.server === 'up' ? 'db' : 'down'; // 503 from our server = database starting; 502-504 from Render = still waking
  } catch {
    return 'down';
  } finally {
    clearTimeout(t);
  }
}

/**
 * "Server is starting" screen. Driven by the backend health check: it stays open, with the real waiting
 * time and the current stage, until /api/health answers OK and the page's own requests have finished.
 * It also stops repeated taps while the server wakes up.
 */
export function ServerWakeOverlay() {
  const [now, setNow] = useState(() => Date.now());
  const [health, setHealth] = useState<Health>('unknown');
  const [oldest, setOldest] = useState<number | null>(null);
  const [since, setSince] = useState<number | null>(null); // when the wait began (real time)
  const [done, setDone] = useState<number | null>(null);   // seconds it took, shown briefly
  const bootAt = useRef(Date.now());

  // page requests (from api())
  useEffect(() => {
    const read = () => setOldest(serverStatus.oldest());
    read();
    return serverStatus.subscribe(read);
  }, []);

  // check the server as soon as the site opens
  useEffect(() => { checkHealth().then(setHealth); }, []);

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const slowRequest = oldest !== null && now - oldest >= SHOW_AFTER_MS;
  const slowBoot = health !== 'ok' && now - bootAt.current >= SHOW_AFTER_MS;
  const waiting = !offline && since === null ? (slowRequest || slowBoot) : since !== null;

  // start the wait
  useEffect(() => {
    if (since === null && !offline && (slowRequest || slowBoot)) {
      setSince(Math.min(oldest ?? Infinity, health !== 'ok' ? bootAt.current : Infinity, Date.now()));
      setHealth((h) => (h === 'ok' ? 'unknown' : h)); // re-check from the start
    }
  }, [since, offline, slowRequest, slowBoot, oldest, health]);

  // clock: tick while anything might be slow
  useEffect(() => {
    if (health === 'ok' && oldest === null && since === null && done === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [health, oldest, since, done]);

  // while waiting, ask /api/health every 2 s
  useEffect(() => {
    if (since === null) return;
    let stop = false;
    const loop = async () => {
      while (!stop) {
        const h = await checkHealth();
        if (stop) return;
        setHealth(h);
        if (h === 'ok') return;
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
    };
    loop();
    return () => { stop = true; };
  }, [since]);

  // finish: server healthy and the page's requests are done
  useEffect(() => {
    if (since !== null && health === 'ok' && oldest === null) {
      setDone(Math.max(1, Math.round((Date.now() - since) / 1000)));
      setSince(null);
    }
  }, [since, health, oldest]);

  useEffect(() => {
    if (done === null) return;
    const t = window.setTimeout(() => setDone(null), 1200);
    return () => window.clearTimeout(t);
  }, [done]);

  if (!waiting && done === null) return null;

  const secs = done ?? Math.max(0, Math.floor((now - (since ?? now)) / 1000));
  const stage = health === 'ok' ? 3 : health === 'db' ? 2 : 1;
  // bar: stage reached (from the health check) plus real elapsed time inside the stage
  const pct = done !== null ? 100 : Math.min(97, [0, 0, 55, 85][stage] + Math.round([0, 55, 30, 12][stage] * (1 - Math.exp(-secs / 20))));
  const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
  const steps = [
    { n: 1, label: 'Starting the server', sub: 'Waking up after being idle' },
    { n: 2, label: 'Connecting to the database', sub: 'Server is up' },
    { n: 3, label: 'Loading your page', sub: 'Almost there' },
  ];
  const title = ['', 'Server is starting…', 'Connecting to database…', 'Loading your page…'][stage];

  return (
    <div role="alertdialog" aria-live="polite" aria-label="Server is starting" className="fixed inset-0 z-[100] grid place-items-center bg-background/60 p-5 backdrop-blur-sm">
      <div className="glass w-full max-w-sm rounded-3xl border border-border p-6 shadow-soft">
        {done !== null ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
            <h2 className="mt-3 font-display text-lg font-extrabold">Server is ready!</h2>
            <p className="mt-1 text-sm text-muted-foreground">Started in {done} second{done > 1 ? 's' : ''}.</p>
          </div>
        ) : (
          <>
            <div className="text-center">
              <div className="relative mx-auto grid size-16 place-items-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-brand-ink/15" />
                <span className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand-ink to-teal-600 text-white"><Server className="size-7" /></span>
              </div>
              <h2 className="mt-4 font-display text-lg font-extrabold">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">The server sleeps when nobody uses it for a while. Waking up usually takes 30–60 seconds.</p>
              <div className="mt-4 font-mono text-4xl font-extrabold tabular-nums text-brand-ink">{mm}:{ss}</div>
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">waiting time</div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-gradient-to-r from-brand-ink to-teal-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
            <ol className="mt-4 space-y-2">
              {steps.map((s) => (
                <li key={s.n} className="flex items-center gap-3 text-sm">
                  {stage > s.n ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
                    : stage === s.n ? <Loader2 className="size-5 shrink-0 animate-spin text-brand-ink" />
                    : <Circle className="size-5 shrink-0 text-muted-foreground/50" />}
                  <span className={stage >= s.n ? 'font-semibold' : 'text-muted-foreground'}>{s.label}
                    {stage === s.n && <span className="block text-xs font-normal text-muted-foreground">{s.sub}</span>}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-center text-xs font-semibold text-amber-700">Please wait. No need to tap again; the page opens by itself.</p>
          </>
        )}
      </div>
    </div>
  );
}
