'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, CloudDownload, Eye, FolderDown, Loader2, Trash2, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { offlineSupported, removeAllOffline, removeOffline, saveOffline, useSavedNotes, type SavedNote } from '@/lib/offline';
import { fmtSize } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/confirm';

function useSupported() {
  const [ok, setOk] = useState(false);
  useEffect(() => { setOk(offlineSupported()); }, []);
  return ok;
}

/** "Save Offline" next to Download (Android app only). Once saved: "Saved" + delete. */
export function SaveOfflineButton({ url, title, group }: { url: string; title: string; group: string }) {
  const ok = useSupported();
  const list = useSavedNotes();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  if (!ok) return null;
  const saved = list.some((x) => x.url === url);

  if (saved) {
    return (
      <div className="flex w-full gap-2 sm:w-auto">
        <Button asChild variant="secondary" size="sm" className="flex-1 text-emerald-700 sm:flex-none">
          <a href="/offline-notes"><CheckCircle2 /> Saved Offline</a>
        </Button>
        <Button
          variant="outline" size="sm" aria-label="Delete offline copy" className="text-red-600"
          onClick={async () => {
            if (!(await confirm({ title: 'Delete offline copy?', description: `"${title}" will be removed from this phone. You can save it again any time.`, confirmText: 'Delete', destructive: true }))) return;
            await removeOffline(url);
            toast.success('Offline copy deleted');
          }}
        ><Trash2 /></Button>
      </div>
    );
  }
  return (
    <Button
      variant="outline" size="sm" disabled={busy} className="w-full sm:w-auto"
      onClick={async () => {
        setBusy(true);
        try { await saveOffline({ url, title, group }); toast.success('Saved for offline. Open it any time from "Offline Notes".'); }
        catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save this file.'); }
        finally { setBusy(false); }
      }}
    >{busy ? <Loader2 className="animate-spin" /> : <CloudDownload />} {busy ? 'Saving…' : 'Save Offline'}</Button>
  );
}

const readerHref = (n: SavedNote) => `/read?f=${encodeURIComponent(n.url)}&t=${encodeURIComponent(n.title)}&back=${encodeURIComponent('/offline-notes')}`;

/** The one place in the app where every saved note is listed. */
export function OfflineNotesList() {
  const ok = useSupported();
  const list = useSavedNotes();
  const confirm = useConfirm();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    up(); window.addEventListener('online', up); window.addEventListener('offline', up);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', up); };
  }, []);

  if (!ok) {
    return <p className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted-foreground">Offline notes work in the Novix Academy Android app. Download the app from the home page, then tap “Save Offline” next to any notes.</p>;
  }
  const total = list.reduce((s, n) => s + n.sizeBytes, 0);
  const groups = [...new Set(list.map((n) => n.group))];

  return (
    <div className="space-y-5">
      {!online && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          <WifiOff className="size-4" /> No internet. Your saved notes still open below.
        </div>
      )}
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          <FolderDown className="mx-auto mb-3 size-10 text-brand-ink/60" />
          Nothing saved yet. Open any chapter and tap <b>Save Offline</b> next to the notes you want.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>{list.length} file{list.length > 1 ? 's' : ''} · {fmtSize(total)} on this phone</span>
            <Button
              variant="outline" size="sm" className="text-red-600"
              onClick={async () => {
                if (!(await confirm({ title: 'Delete all offline notes?', description: 'Every saved file will be removed from this phone.', confirmText: 'Delete all', destructive: true }))) return;
                await removeAllOffline();
                toast.success('All offline notes deleted');
              }}
            ><Trash2 /> Delete all</Button>
          </div>
          {groups.map((g) => (
            <section key={g} className="space-y-3">
              <h2 className="text-sm font-bold text-brand-ink">{g}</h2>
              {list.filter((n) => n.group === g).map((n) => (
                <div key={n.url} className="glass flex flex-wrap items-center gap-4 rounded-2xl border border-border p-4 shadow-soft">
                  <span className="grid h-14 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-red-300 to-red-500 text-[11px] font-extrabold text-white">PDF</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-bold">{n.title}</h3>
                    <p className="text-[13px] text-muted-foreground">{fmtSize(n.sizeBytes)} · saved {new Date(n.savedAt).toLocaleDateString()}</p>
                  </div>
                  <div className="flex w-full gap-2 sm:w-auto">
                    {/* plain link: a full page load also works without internet */}
                    <Button asChild variant="secondary" size="sm" className="flex-1 sm:flex-none"><a href={readerHref(n)}><Eye /> Open</a></Button>
                    <Button
                      variant="outline" size="sm" className="flex-1 text-red-600 sm:flex-none"
                      onClick={async () => {
                        if (!(await confirm({ title: 'Delete offline copy?', description: `"${n.title}" will be removed from this phone.`, confirmText: 'Delete', destructive: true }))) return;
                        await removeOffline(n.url);
                        toast.success('Offline copy deleted');
                      }}
                    ><Trash2 /> Delete</Button>
                  </div>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
