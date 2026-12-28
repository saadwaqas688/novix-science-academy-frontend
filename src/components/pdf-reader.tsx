'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Maximize2, Minus, Plus } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { errMsg } from '@/lib/api';

/* Plain in-app PDF viewer: shows every page on screen like a normal PDF viewer
   (scroll, +/- zoom, pinch zoom on phones). No highlighting. */

const ZOOMS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const MIN_ZOOM = 1, MAX_ZOOM = 3;
const ZOOM_KEY = 'novix.reader.zoom';
const readZoom = () => { try { const v = Number(localStorage.getItem(ZOOM_KEY)); return v >= MIN_ZOOM && v <= MAX_ZOOM ? v : null; } catch { return null; } };
const saveZoom = (v: number) => { try { localStorage.setItem(ZOOM_KEY, String(v)); } catch { /* ignore */ } };

/* ---------- pdf.js loader (browser only) ---------- */

type PdfJs = typeof import('pdfjs-dist');
let pdfjsPromise: Promise<PdfJs> | null = null;
function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
      const lib = m as unknown as PdfJs;
      lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      return lib;
    });
  }
  return pdfjsPromise;
}

/** Load pdf.js now (while online) so the reader also works later without internet. */
export function warmPdfJs() {
  return loadPdfJs().then(() => fetch('/pdfjs/pdf.worker.min.mjs')).then(() => undefined);
}

/* ---------- main viewer ---------- */

export function PdfReader({ fileUrl }: { fileUrl: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinchRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoomState] = useState(1);
  const zoomRef = useRef(1);
  // remembered zoom; on phones start a little larger than fit-to-width
  useEffect(() => {
    const z = readZoom() ?? (window.innerWidth < 640 ? 1.25 : 1);
    zoomRef.current = z; setZoomState(z);
  }, []);
  const centered = useRef(false);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState('');
  const [width, setWidth] = useState(0);

  // load the document
  useEffect(() => {
    let cancelled = false; let loaded: PDFDocumentProxy | null = null;
    setDoc(null); setLoadError('');
    loadPdfJs()
      .then((lib) => lib.getDocument({ url: fileUrl, disableRange: true }).promise)
      .then((d) => { loaded = d; if (!cancelled) setDoc(d); else d.destroy(); })
      .catch((e) => { if (!cancelled) setLoadError(errMsg(e)); });
    return () => { cancelled = true; loaded?.destroy(); };
  }, [fileUrl]);

  // follow the container width (re-render pages on resize)
  useEffect(() => {
    const el = scrollRef.current; if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(([e]) => { clearTimeout(t); t = setTimeout(() => setWidth(Math.min(900, Math.floor(e.contentRect.width))), 120); });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);

  // zoom: keep the point in the middle of the screen in place
  const applyZoom = useCallback((next: number, cx?: number, cy?: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));
    const prev = zoomRef.current; if (z === prev) return;
    const sc = scrollRef.current;
    const rect = sc?.getBoundingClientRect();
    const px = cx ?? (rect ? rect.left + rect.width / 2 : 0);
    const py = cy ?? window.innerHeight / 2;
    const docX = sc && rect ? sc.scrollLeft + (px - rect.left) : 0;
    const docY = window.scrollY + py;
    const topOffset = rootRef.current ? rootRef.current.getBoundingClientRect().top + window.scrollY : 0;
    zoomRef.current = z; setZoomState(z); saveZoom(z);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const k = z / prev;
      if (sc && rect) sc.scrollLeft = docX * k - (px - rect.left);
      window.scrollTo({ top: topOffset + (docY - topOffset) * k - py });
    }));
  }, []);
  const stepZoom = (dir: 1 | -1) => {
    const cur = zoomRef.current;
    const next = dir > 0 ? ZOOMS.find((z) => z > cur + 0.01) ?? MAX_ZOOM : [...ZOOMS].reverse().find((z) => z < cur - 0.01) ?? MIN_ZOOM;
    applyZoom(next);
  };

  // two-finger pinch on phones: preview with a CSS transform, re-render on release
  useEffect(() => {
    const el = scrollRef.current; if (!el) return;
    let start = 0, ratio = 1, cx = 0, cy = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      start = dist(e.touches); ratio = 1;
      cx = (e.touches[0].clientX + e.touches[1].clientX) / 2; cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const p = pinchRef.current; if (p) { const b = p.getBoundingClientRect(); p.style.transformOrigin = `${cx - b.left}px ${cy - b.top}px`; }
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      const z = zoomRef.current;
      ratio = Math.min(MAX_ZOOM / z, Math.max(MIN_ZOOM / z, dist(e.touches) / start));
      if (pinchRef.current) pinchRef.current.style.transform = `scale(${ratio})`;
    };
    const onEnd = (e: TouchEvent) => {
      if (!start || e.touches.length >= 2) return;
      start = 0;
      if (pinchRef.current) pinchRef.current.style.transform = '';
      if (Math.abs(ratio - 1) > 0.04) applyZoom(zoomRef.current * ratio, cx, cy);
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => { el.removeEventListener('touchstart', onStart); el.removeEventListener('touchmove', onMove); el.removeEventListener('touchend', onEnd); el.removeEventListener('touchcancel', onEnd); };
  }, [applyZoom]);

  // first render: centre the page horizontally when zoomed in
  useEffect(() => {
    if (centered.current || !doc || !width) return;
    centered.current = true;
    requestAnimationFrame(() => { const sc = scrollRef.current; if (sc) sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) / 2; });
  }, [doc, width]);

  return (
    <div className="relative">
      {/* toolbar */}
      <div className="sticky top-16 z-20 -mx-4 mb-3 flex items-center gap-2 border-b border-border bg-background/90 px-4 py-2 backdrop-blur-xl sm:top-[68px] sm:mx-0 sm:rounded-2xl sm:border sm:px-3">
        <div className="flex items-center rounded-full border border-border bg-background">
          <button type="button" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => stepZoom(-1)} className="grid size-9 place-items-center rounded-full disabled:opacity-35"><Minus className="size-4" /></button>
          <button type="button" aria-label="Fit to width" title="Fit to width" onClick={() => applyZoom(1)} className="min-w-12 px-1 text-center text-[13px] font-bold tabular-nums">{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => stepZoom(1)} className="grid size-9 place-items-center rounded-full disabled:opacity-35"><Plus className="size-4" /></button>
        </div>
        {zoom !== 1 && <button type="button" aria-label="Fit to width" onClick={() => applyZoom(1)} className="grid size-9 place-items-center rounded-full border border-border bg-background"><Maximize2 className="size-4" /></button>}
        <span className="hidden text-[13px] text-muted-foreground sm:inline">Pinch or +/− to zoom</span>
        {doc && <span className="ml-auto text-[13px] font-semibold text-muted-foreground">{doc.numPages} page{doc.numPages > 1 ? 's' : ''}</span>}
      </div>

      <div ref={scrollRef} className="-mx-4 overflow-x-auto overscroll-x-contain sm:mx-0" style={{ touchAction: 'pan-x pan-y' }}>
        <div ref={pinchRef} className="origin-top-left" style={{ width: width ? width * zoom : undefined, margin: zoom === 1 ? '0 auto' : undefined }}>
          <div ref={rootRef} className="space-y-3 sm:space-y-4">
            {loadError && <p className="rounded-2xl border border-border p-6 text-center text-sm text-red-600">Could not open the notes: {loadError}</p>}
            {!doc && !loadError && <div className="grid place-items-center py-24 text-muted-foreground"><Loader2 className="size-6 animate-spin" /></div>}
            {doc && width > 0 && Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i + 1} doc={doc} pageNumber={i + 1} width={Math.round(width * zoom)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- one page: canvas only ---------- */

function PdfPage({ doc, pageNumber, width }: { doc: PDFDocumentProxy; pageNumber: number; width: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      const scale = width / base.width;
      const viewport = page.getViewport({ scale });
      setSize({ w: viewport.width, h: viewport.height });
      const canvas = canvasRef.current;
      if (!canvas) return;
      // sharp text on phones, but keep the canvas within safe browser limits
      const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3, 4096 / viewport.width, 16_000_000 / (viewport.width * viewport.height)));
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      const rt = page.render({ canvasContext: ctx, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      task = rt;
      await rt.promise.catch(() => undefined);
    })().catch(() => undefined);
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, pageNumber, width]);

  return (
    <div data-page={pageNumber}
      className="relative mx-auto overflow-hidden bg-white shadow-soft sm:rounded-lg"
      style={{ width: size?.w ?? width, height: size?.h ?? width * 1.414 }}>
      <canvas ref={canvasRef} className="absolute inset-0" />
      <span className="pointer-events-none absolute right-2 bottom-1.5 text-[10.5px] text-slate-400">{pageNumber}</span>
    </div>
  );
}
