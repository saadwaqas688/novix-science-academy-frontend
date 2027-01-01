// Builds two manifests from files in public/ (runs before `npm run build` and `npm run dev`):
//   public/notes/class-<n>/<subject>/ch-<n>.pdf          -> src/lib/notes-manifest.json
//   public/notes/class-<n>/<subject>/ch-<n>-ex-<x.y>.pdf  (extra notes, e.g. one per exercise)
//   public/quizzes/class-<n>/<subject>/ch-<n>.json  -> src/lib/quiz-manifest.json
// To add content: drop the file in the right folder and push.
import fs from 'fs';
import path from 'path';

function walk(root, ext, onFile) {
  if (!fs.existsSync(root)) return;
  for (const cls of fs.readdirSync(root)) {
    const m = cls.match(/^class-(\d+)$/); if (!m) continue;
    for (const subject of fs.readdirSync(path.join(root, cls))) {
      const dir = path.join(root, cls, subject);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const file of fs.readdirSync(dir)) {
        const c = file.match(new RegExp(`^ch-(\\d+)(?:-(.+))?\\.${ext}$`, 'i')); if (!c) continue;
        onFile({ cls: m[1], subject, chapter: Number(c[1]), part: c[2] || '', file: path.join(dir, file), url: `/${path.basename(root)}/${cls}/${subject}/${file}` });
      }
    }
  }
}

const notes = {};
const partTitle = (part) => {
  if (!part) return 'Chapter notes';
  const ex = part.match(/^ex-?(.+)$/i);
  return ex ? `Exercise ${ex[1]}` : part.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
};
walk(path.resolve('public/notes'), 'pdf', (f) => {
  (notes[`${f.cls}/${f.subject}/${f.chapter}`] ||= []).push({ url: f.url, sizeBytes: fs.statSync(f.file).size, part: f.part, title: partTitle(f.part) });
});
for (const list of Object.values(notes)) list.sort((a, b) => (a.part === '' ? -1 : b.part === '' ? 1 : a.part.localeCompare(b.part, undefined, { numeric: true })));
fs.writeFileSync(path.resolve('src/lib/notes-manifest.json'), JSON.stringify(notes, null, 2) + '\n');

// Extra notes tabs (same folder layout as public/notes):
//   public/chapter-notes/...  -> src/lib/chapter-notes-manifest.json  (topic-wise SLO / concept based notes)
//   public/student-notes/...  -> src/lib/student-notes-manifest.json  (version 2 for average students)
//   public/numericals/...     -> src/lib/numericals-manifest.json     (numerical problems, single page version)
//   public/srq/...            -> src/lib/srq-manifest.json            (exercise short response questions)
//   public/only-exercise/...  -> src/lib/only-exercise-manifest.json  (exercise SRQs with short answers + numericals)
//   public/short-notes/...    -> src/lib/short-notes-manifest.json    (chapter Q&A boxes + exam focus summaries)
//   public/short-notes-v2/...  -> src/lib/short-notes-v2-manifest.json (questions with short answers only)
//   public/short-notes-v3/...  -> src/lib/short-notes-v3-manifest.json (short answers + self assessment + exercise)
//   public/short-notes-v4/...  -> src/lib/short-notes-v4-manifest.json (Version 3 with shorter answers)
//   public/old-chapter-notes/... -> src/lib/old-chapter-notes-manifest.json (earlier SLO-format chapter notes)
for (const [dir, out, defaultTitle] of [
  ['chapter-notes', 'chapter-notes-manifest.json', 'Chapter notes (SLO & concept based)'],
  ['student-notes', 'student-notes-manifest.json', 'Student notes (Version 2 – for average students)'],
  ['numericals', 'numericals-manifest.json', 'Numerical problems (step by step solutions)'],
  ['srq', 'srq-manifest.json', 'Short response questions (long and short answers)'],
  ['only-exercise', 'only-exercise-manifest.json', 'Only exercise (short questions + numericals)'],
  ['short-notes', 'short-notes-manifest.json', 'Short chapter notes (Q&A boxes + exam focus)'],
  ['short-notes-v2', 'short-notes-v2-manifest.json', 'Short chapter notes Version 2 (questions with short answers)'],
  ['short-notes-v3', 'short-notes-v3-manifest.json', 'Short chapter notes Version 3 (short answers, self assessment and exercise)'],
  ['short-notes-v4', 'short-notes-v4-manifest.json', 'Short chapter notes Version 4 (shorter answers, self assessment and exercise)'],
  ['old-chapter-notes', 'old-chapter-notes-manifest.json', 'Old chapter notes (SLO & concept based)'],
]) {
  const extra = {};
  walk(path.resolve('public', dir), 'pdf', (f) => {
    (extra[`${f.cls}/${f.subject}/${f.chapter}`] ||= []).push({ url: f.url, sizeBytes: fs.statSync(f.file).size, part: f.part, title: f.part ? partTitle(f.part) : defaultTitle });
  });
  for (const list of Object.values(extra)) list.sort((a, b) => (a.part === '' ? -1 : b.part === '' ? 1 : a.part.localeCompare(b.part, undefined, { numeric: true })));
  fs.writeFileSync(path.resolve('src/lib', out), JSON.stringify(extra, null, 2) + '\n');
}

const quizzes = {};
walk(path.resolve('public/quizzes'), 'json', (f) => {
  if (f.part) return;
  const data = JSON.parse(fs.readFileSync(f.file, 'utf8'));
  const ids = new Set();
  for (const q of data.quizzes) {
    if (ids.has(q.id)) throw new Error(`${f.file}: duplicate quiz id ${q.id}`);
    ids.add(q.id);
    q.questions.forEach((x, i) => {
      if (!x.q || !Array.isArray(x.options) || x.options.length < 2 || !(x.answer >= 0 && x.answer < x.options.length))
        throw new Error(`${f.file}: quiz ${q.id} question ${i + 1} is invalid`);
    });
  }
  quizzes[`${f.cls}/${f.subject}/${f.chapter}`] = {
    url: f.url, chapterTitle: data.chapterTitle || '',
    quizzes: data.quizzes.map((q) => ({ id: q.id, topic: q.topic, count: q.questions.length })),
  };
});
fs.writeFileSync(path.resolve('src/lib/quiz-manifest.json'), JSON.stringify(quizzes, null, 2) + '\n');
console.log(`manifest: ${Object.values(notes).flat().length} notes file(s), ${Object.values(quizzes).reduce((n, c) => n + c.quizzes.length, 0)} quiz(zes)`);
