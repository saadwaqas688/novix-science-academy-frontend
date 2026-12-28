import type { Metadata } from 'next';
import { FolderDown } from 'lucide-react';
import { OfflineNotesList } from '@/components/offline-ui';

export const metadata: Metadata = { title: 'Offline Notes' };

/** All notes saved on this phone with "Save Offline" (Android app). Opens without internet. */
export default function OfflineNotesPage() {
  return (
    <>
      <h1 className="mb-1 flex items-center gap-2 font-display text-2xl font-extrabold sm:text-3xl"><FolderDown className="size-7 text-brand-ink" /> Offline Notes</h1>
      <p className="mb-6 text-sm text-muted-foreground">Notes saved on this phone. They open even without internet.</p>
      <OfflineNotesList />
    </>
  );
}
