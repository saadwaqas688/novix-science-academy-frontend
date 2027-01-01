import manifest from './notes-manifest.json';
import chapterManifest from './chapter-notes-manifest.json';
import studentManifest from './student-notes-manifest.json';
import numericalsManifest from './numericals-manifest.json';
import srqManifest from './srq-manifest.json';
import onlyExerciseManifest from './only-exercise-manifest.json';
import shortNotesManifest from './short-notes-manifest.json';
import oldChapterNotesManifest from './old-chapter-notes-manifest.json';
import shortNotesV2Manifest from './short-notes-v2-manifest.json';
import shortNotesV3Manifest from './short-notes-v3-manifest.json';
import shortNotesV4Manifest from './short-notes-v4-manifest.json';

export type StaticNote = { fileUrl: string; fileName: string; sizeBytes: number; title: string };

/**
 * Notes PDFs shipped with the frontend:
 *   public/notes/class-<n>/<subject>/ch-<n>.pdf           (whole chapter)
 *   public/notes/class-<n>/<subject>/ch-<n>-ex-<x.y>.pdf  (one exercise)
 */
type Manifest = Record<string, { url: string; sizeBytes: number; part: string; title: string }[]>;

export function staticNotes(subjectSlug: string, classLevel: string, chapterNumber: number, source: Manifest = manifest as Manifest, kind = 'notes'): StaticNote[] {
  const list = (source as Record<string, { url: string; sizeBytes: number; part: string; title: string }[]>)[`${classLevel}/${subjectSlug}/${chapterNumber}`] ?? [];
  return list.map((n) => ({
    fileUrl: n.url,
    fileName: `${subjectSlug}-class${classLevel}-chapter${chapterNumber}${n.part ? `-${n.part}` : ''}-${kind}.pdf`,
    sizeBytes: n.sizeBytes,
    title: n.title,
  }));
}

/** Topic-wise SLO / concept based notes: public/chapter-notes/class-<n>/<subject>/ch-<n>.pdf */
export function staticChapterNotes(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, chapterManifest as Manifest, 'chapter-notes');
}

/** Version 2 notes for average students: public/student-notes/class-<n>/<subject>/ch-<n>.pdf */
export function staticStudentNotes(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, studentManifest as Manifest, 'student-notes');
}

/** Numerical problems with step by step solutions: public/numericals/class-<n>/<subject>/ch-<n>.pdf */
export function staticNumericals(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, numericalsManifest as Manifest, 'numericals');
}

/** Exercise short response questions (long and short answers): public/srq/class-<n>/<subject>/ch-<n>.pdf */
export function staticSrq(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, srqManifest as Manifest, 'srq');
}

/** Only exercise: short response questions (short answers) + numericals, public/only-exercise/class-<n>/<subject>/ch-<n>.pdf */
export function staticOnlyExercise(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, onlyExerciseManifest as Manifest, 'only-exercise');
}

/** Short chapter notes (Q&A boxes + exam focus summaries): public/short-notes/class-<n>/<subject>/ch-<n>.pdf */
export function staticShortNotes(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, shortNotesManifest as Manifest, 'short-notes');
}

/** Short chapter notes Version 2 (questions with short answers only): public/short-notes-v2/class-<n>/<subject>/ch-<n>.pdf */
export function staticShortNotesV2(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, shortNotesV2Manifest as Manifest, 'short-notes-v2');
}

/** Short chapter notes Version 3 (short answers + self assessment + exercise): public/short-notes-v3/class-<n>/<subject>/ch-<n>.pdf */
export function staticShortNotesV3(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, shortNotesV3Manifest as Manifest, 'short-notes-v3');
}

/** Short chapter notes Version 4 (V3 with shorter answers): public/short-notes-v4/class-<n>/<subject>/ch-<n>.pdf */
export function staticShortNotesV4(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, shortNotesV4Manifest as Manifest, 'short-notes-v4');
}

/** Earlier SLO-format chapter notes kept after the map-format Chapter Notes replaced them: public/old-chapter-notes/class-<n>/<subject>/ch-<n>.pdf */
export function staticOldChapterNotes(subjectSlug: string, classLevel: string, chapterNumber: number): StaticNote[] {
  return staticNotes(subjectSlug, classLevel, chapterNumber, oldChapterNotesManifest as Manifest, 'old-chapter-notes');
}
