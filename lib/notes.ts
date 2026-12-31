/** Short comments the visitor writes on years of the recorded animation. Anyone can make a link: they are only ever shown as plain text. */
import { dueAt } from '@/lib/clock';
import type { Clock } from '@/lib/clock';

export interface Note { year: number; text: string }
/** They travel in the address */
export const MAX_NOTE = 80;

/** On one line, without what could hide or reverse the text around it, or pile signs over the map */
export function cleanNote(text: string): string {
  const plain = text.normalize('NFC').replace(/\s+/gu, ' ')
    // Two of them shape the letters of Hindi, Urdu or an emoji
    .replace(/(?![\u200C\u200D])[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/gu, '')
    .replace(/(\p{M}{4})\p{M}+/gu, '$1')
    .replace(/ +/g, ' ').trim();
  return [...plain].slice(0, MAX_NOTE).join('').trim();
}

/** Time to read it, once it has been noticed */
const readMs = (text: string): number => 1200 + [...text].length * 55;

/** The one on screen while the years play: from its year on, for as long as its pause lasts or as it takes to read, until the next one. */
export function noteAt(notes: Note[], clock: Clock, now: number): (Note & { until: number }) | null {
  let shown: (Note & { until: number }) | null = null;
  for (const note of notes) {
    if (note.year < clock.from) continue;
    const due = note.year === clock.from ? clock.setAt : dueAt(clock, note.year);
    if (due > now) break;
    const rest = clock.rests.find(({ year }) => year === note.year);
    const leaves = rest ? dueAt(clock, note.year) + rest.seconds * 1000 : 0;
    shown = { ...note, until: Math.max(due + readMs(note.text), leaves) };
  }
  return shown && now < shown.until ? shown : null;
}
