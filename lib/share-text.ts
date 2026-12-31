/**
 * Text of the shared images in the scripts that next/og cannot write: Arabic and Indic letters change
 * shape with their neighbours, and Chinese and Japanese would need fonts of several megabytes. Each line is drawn
 * by resvg with a font cut down to the site's own texts (scripts/build-share-fonts.py).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Blob, Buffer as TextBuffer, Face, Font, shape } from 'harfbuzzjs';
import { Resvg } from '@resvg/resvg-js';
import { localeInfo } from '@/lib/i18n/locales';
import type { Locale } from '@/lib/domains/types';

const FONTS: Partial<Record<Locale, { family: string; file: string }>> = {
  zh: { family: 'Noto Sans SC', file: 'noto-sc' },
  ja: { family: 'Noto Sans JP', file: 'noto-jp' },
  hi: { family: 'Noto Sans Devanagari', file: 'noto-devanagari' },
  bn: { family: 'Noto Sans Bengali', file: 'noto-bengali' },
  ar: { family: 'Noto Sans Arabic', file: 'noto-arabic' },
  ur: { family: 'Noto Sans Arabic', file: 'noto-arabic' },
};

export const needsDrawing = (locale: Locale) => FONTS[locale] !== undefined;

interface DrawOptions {
  locale: Locale;
  size: number;
  bold: boolean;
  color: string;
  /** Longer texts go on several lines */
  width?: number;
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** resvg makes the Indic vowel signs overlap: these scripts are laid out by HarfBuzz, as in browsers */
const INDIC: Locale[] = ['hi', 'bn'];
const indicFonts = new Map<string, { font: Font; unit: number }>();

function indicFont(path: string) {
  let entry = indicFonts.get(path);
  if (!entry) {
    const file = readFileSync(path);
    const face = new Face(new Blob(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
    entry = { font: new Font(face), unit: face.upem };
    indicFonts.set(path, entry);
  }
  return entry;
}

/** The line as shapes, for resvg to paint, and its width */
function indicShapes(line: string, path: string, size: number): { shapes: string; width: number } {
  const { font, unit } = indicFont(path);
  const buffer = new TextBuffer();
  buffer.addText(line);
  buffer.guessSegmentProperties();
  shape(font, buffer);
  const positions = buffer.getGlyphPositions();
  let pen = 0;
  const glyphs = buffer.getGlyphInfos().map((glyph, i) => {
    const { xAdvance, xOffset, yOffset } = positions[i]!;
    const at = pen + xOffset;
    pen += xAdvance;
    return `<path transform="translate(${at} ${yOffset})" d="${font.glyphToPath(glyph.codepoint)}"/>`;
  });
  const scale = size / unit;
  return { shapes: `<g transform="scale(${scale} ${-scale})">${glyphs.join('')}</g>`, width: pen * scale };
}

/** Room a line takes, to draw around it */
export function textWidth(text: string, { locale, size }: { locale: Locale; size: number }): number {
  if (needsDrawing(locale)) return drawText(text, { locale, size, bold: true, color: '#fff' })[0]?.width ?? 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="${size * 2}"><text y="${size}" font-family="Inter" font-size="${size}" font-weight="700">${escape(text)}</text></svg>`;
  const box = new Resvg(svg, { font: { loadSystemFonts: false, fontFiles: [join(process.cwd(), 'assets/fonts/inter-700.ttf')], defaultFontFamily: 'Inter' } }).innerBBox();
  return box ? box.x + box.width : 0;
}

/** Closing marks, small letters and the long vowel sign never start a line; opening brackets never end one */
const NO_START = /^[、。，．・：；？！）」』】〉》％%)\]!?:;,./ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/;
const NO_END = /[（「『【〈《([]$/;

/** The pieces between which a line may break */
function breakable(text: string, locale: Locale): string[] {
  // Chinese breaks anywhere, except inside the Latin words and numbers it holds
  if (locale === 'zh') return text.match(/[\x21-\x7e]+|\s|[^\x21-\x7e\s]/g) ?? [];
  if (locale !== 'ja') return text.split(/(?<=\s)/);
  // Japanese has no spaces: it breaks between words
  const pieces: string[] = [];
  for (const { segment } of new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)) {
    const last = pieces[pieces.length - 1];
    if (last !== undefined && (NO_START.test(segment) || NO_END.test(last))) pieces[pieces.length - 1] = last + segment;
    else pieces.push(segment);
  }
  return pieces;
}

/** Sharper than the final size, for the resampling */
const SCALE = 2;

export function drawText(text: string, { locale, size, bold, color, width = Infinity }: DrawOptions): Array<{ src: string; width: number; height: number }> {
  const { family, file } = FONTS[locale]!;
  const weight = bold ? 700 : 400;
  const path = (name: string) => join(process.cwd(), `assets/fonts/${name}-${weight}.ttf`);
  // Marks that set the direction of the whole line, whatever its first letter
  const [open, close] = localeInfo(locale).dir === 'rtl' ? ['\u202b', '\u202c'] : ['', ''];

  const content = (line: string, x: number) => {
    const y = size * 1.12;
    if (INDIC.includes(locale)) return `<g fill="${color}" transform="translate(${x} ${y})">${indicShapes(line, path(file), size).shapes}</g>`;
    return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${color}">${open}${escape(line)}${close}</text>`;
  };
  const render = (line: string, x: number, w: number, h: number) =>
    new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${content(line, x)}</svg>`, {
      fitTo: { mode: 'zoom', value: SCALE },
      font: { loadSystemFonts: false, fontFiles: [path(file), path('inter')], defaultFontFamily: family },
    });
  const box = (line: string) =>
    INDIC.includes(locale) ? { x: 0, width: indicShapes(line, path(file), size).width } : render(line, 0, 4000, size * 2).innerBBox();
  const measure = (line: string) => box(line)?.width ?? 0;

  const pieces = breakable(text, locale);
  const lines: string[] = [];
  for (const piece of pieces) {
    const last = lines[lines.length - 1];
    if (last !== undefined && measure((last + piece).trim()) <= width) lines[lines.length - 1] = last + piece;
    else lines.push(piece);
  }

  const height = Math.round(size * 1.6);
  return lines.map((line) => {
    // A right-to-left line may start left of its origin: it is drawn from where its ink begins
    const ink = box(line.trim());
    const w = Math.ceil((ink?.width ?? 0) + 4);
    const png = render(line.trim(), 2 - (ink?.x ?? 0), w, height).render().asPng();
    return { src: `data:image/png;base64,${png.toString('base64')}`, width: w, height };
  });
}
