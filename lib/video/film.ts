/**
 * Draws a story image by image, for a video: the countries, the year, the figures of the country or the ranking.
 * Nothing here depends on the clock nor on the screen: a slow phone takes longer, and makes the same video.
 */
import { legendTicks } from '@/components/map/MapLegend';
import { dueAt, yearAt } from '@/lib/clock';
import { loadCountryShapes } from '@/lib/countryShapes';
import { localeInfo } from '@/lib/i18n/locales';
import { circlePath } from '@/lib/marks';
import { yOfLat } from '@/lib/mapMargins';
import { noteAt } from '@/lib/notes';
import { poseAt, worldPx } from '@/lib/replay/path';
import { BAND_COLORS, MAP_COLOR_STOPS, NEUTRAL_COLOR_STOPS } from '@/lib/scoring';
import { t, ui } from '@/lib/utils/i18n';
import { SITE } from '@/lib/video/qr';
import { cardOf, indexAt, isRankMap, rowsOf, scoresOf, viewKey } from '@/lib/video/story';
import type { HistoryFrame } from '@/lib/history';
import type { Note } from '@/lib/notes';
import type { Code } from '@/lib/video/qr';
import type { Card, Row, Story, View } from '@/lib/video/story';

/** Sizes below are in points; a point is SCALE pixels */
const SCALE = 2.5;
const WIDTH = 432;
const FILM_HEIGHT = 540;
/** An image is a little higher, for its QR code */
const IMAGE_HEIGHT = 576;
export const FPS = 30;

const OCEAN = '#0B1219';
const PANEL = '#121B26';
const INK = '#EAF0F6';
const FAINT = '#A9B5C2';
/** As in tailwind.config.ts */
const PEN = '#FF3344';

/** The pace of the site: see useTimeline */
const DURATION_MS = 8000;
const [MIN_YEAR_MS, MAX_YEAR_MS] = [110, 900];
const FIRST_MS = 900;
/** Long enough to read the last figures before the video starts again */
const END_MS = 2200;
/** The map takes this long to follow a panel that opens */
const EASE_MS = 125;

const PAD = 16;
const HEAD = 104;
const FILM_FOOT = 52;
const IMAGE_FOOT = 116;
/** The QR code: whole pixels, for its squares to stay sharp, and the margin its reading needs */
const QR = { room: 104, margin: 4 };
const ROWS = 7;
const ROW = 21;
const LAID_BEARING = 60;
const NOTE_WIDTH = 330;
const NOTE_FADE_MS = 250;

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
type Stops = ReadonlyArray<readonly [at: number, color: Rgb]>;
const [STOPS, NEUTRAL_STOPS] = [MAP_COLOR_STOPS, NEUTRAL_COLOR_STOPS].map((stops): Stops => stops.map(([at, color]) => [at, rgb(color)])) as [Stops, Stops];
const NO_DATA = rgb(BAND_COLORS.nodata);
const mix = (a: Rgb, b: Rgb, share: number): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * share) as Rgb;
function colorOf(score: number, stops: Stops): Rgb {
  if (score < 0) return NO_DATA;
  const i = Math.max(1, stops.findIndex(([at]) => at >= score));
  const [[low, from], [high, to]] = [stops[i - 1]!, stops[i]!];
  return mix(from, to, (score - low) / (high - low));
}

/** The world is this wide in the shapes, to keep their figures away from tiny decimals */
const UNIT = 4096;
interface Shape { code: string; rings: Float64Array[]; x: number; y: number; radius: number; paths: Map<number, Path2D> }
function shapeOf({ geometry, properties }: GeoJSON.Feature): Shape | null {
  const code = String(properties?.['ISO3166-1-Alpha-2'] ?? '');
  if (code === 'AQ' || (geometry?.type !== 'Polygon' && geometry?.type !== 'MultiPolygon')) return null;
  let [west, east, north, south] = [Infinity, -Infinity, Infinity, -Infinity];
  const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).flat().map((ring) => {
    const points = new Float64Array(ring.length * 2);
    ring.forEach(([lng = 0, lat = 0], i) => {
      const [x, y] = [(lng / 360 + 0.5) * UNIT, yOfLat(Math.max(-85, Math.min(85, lat))) * UNIT];
      points[2 * i] = x;
      points[2 * i + 1] = y;
      [west, east, north, south] = [Math.min(west, x), Math.max(east, x), Math.min(north, y), Math.max(south, y)];
    });
    return points;
  });
  return { code, rings, x: (west + east) / 2, y: (north + south) / 2, radius: Math.hypot(east - west, south - north) / 2, paths: new Map() };
}

/** Finest detail worth drawing, in pixels of the video */
const DETAIL_PX = 0.6;
/**
 * The outline for this zoom: half a million points would hold back a phone, most of them inside the same pixel.
 * They are set on a grid finer than the pixels, the same for all: neighbours keep the same border.
 */
function pathAt(shape: Shape, zoom: number): Path2D {
  const level = Math.ceil(zoom);
  let path = shape.paths.get(level);
  if (path) return path;
  shape.paths.set(level, (path = new Path2D()));
  const grid = (UNIT * DETAIL_PX) / (worldPx(level) * SCALE);
  for (const ring of shape.rings) {
    let [lastX, lastY] = [NaN, NaN];
    for (let i = 0; i < ring.length; i += 2) {
      const [x, y] = [Math.round(ring[i]! / grid), Math.round(ring[i + 1]! / grid)];
      if (x === lastX && y === lastY) continue;
      if (i === 0) path.moveTo(x * grid, y * grid);
      else path.lineTo(x * grid, y * grid);
      [lastX, lastY] = [x, y];
    }
    path.closePath();
  }
  return path;
}

const FLAG_MS = 4000;
/** From another site: without an answer, the names do without */
async function loadFlag(code: string): Promise<ImageBitmap | null> {
  try {
    const response = await fetch(`https://flagcdn.com/w80/${code.toLowerCase()}.png`, { signal: AbortSignal.timeout(FLAG_MS) });
    return response.ok ? await createImageBitmap(await response.blob()) : null;
  } catch {
    return null;
  }
}

const halfTurn = (bearing: number) => bearing - Math.round(bearing / 360) * 360;
/** A map laid on its side is shown upright, as the site does on a screen that needs no turning */
const upright = (bearing: number) => 28.6 * Math.sin((2 * bearing * Math.PI) / 180);

export interface Film {
  canvas: HTMLCanvasElement;
  /** Number of images */
  length: number;
  /** In order, each once: the panels slide from one image to the next */
  draw: (image: number) => void;
}

export async function prepareFilm(story: Story, code: Code | null = null): Promise<Film> {
  const { replay: { stacks, keys, rests, notes }, views, first, last, locale, still } = story;
  const canvas = document.createElement('canvas');
  const [HEIGHT, FOOT] = still === undefined || !code ? [FILM_HEIGHT, FILM_FOOT] : [IMAGE_HEIGHT, IMAGE_FOOT];
  Object.assign(canvas, { width: WIDTH * SCALE, height: HEIGHT * SCALE });
  // Opaque: nothing shows through a video
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size: number, weight = 400) => { ctx.font = `${weight} ${size}px ${family}`; };

  const yearMs = Math.min(MAX_YEAR_MS, Math.max(MIN_YEAR_MS, DURATION_MS / Math.max(1, last - first)));
  const clock = { setAt: 0, startedAt: FIRST_MS, from: first, yearMs, rests: rests.filter(({ year }) => year >= first && year < last) };
  const overAt = dueAt(clock, last);
  /** Stays to the end, which waits for it to be read */
  const lastNote = noteAt(notes, clock, overAt);
  const length = still !== undefined ? 1 : Math.round((Math.max(overAt + END_MS, lastNote?.until ?? 0) * FPS) / 1000);
  const noteOf = (image: number): Note | null => {
    if (still !== undefined) return notes[0] ?? null;
    const ms = (image * 1000) / FPS;
    return ms >= overAt ? lastNote : noteAt(notes, clock, ms);
  };
  const yearOf = (image: number) => still ?? yearAt(clock, (image * 1000) / FPS);

  /** Once the years are over, what was done after them too */
  const stackAt = (year: number) => stacks.findLast((stack) => stack.year <= (year >= last ? Infinity : year)) ?? stacks[0]!;

  const rankingOf = (image: number) => {
    const { nav } = stackAt(yearOf(image));
    const view = views.get(viewKey(nav))!;
    return nav.ranking ? rowsOf(story, view, view.frames[indexAt(view.frames, yearOf(image))]!, nav, ROWS) : [];
  };
  const codes = new Set(stacks.flatMap(({ nav }) => nav.countryCode ?? []));
  for (let image = 0; image < length; image += 3) rankingOf(image).forEach(({ code }) => codes.add(code));
  const flags = new Map<string, ImageBitmap | null>();
  const [collection] = await Promise.all([
    loadCountryShapes(),
    ...[...codes].map(async (code) => { flags.set(code, await loadFlag(code)); }),
    ...[400, 600, 800].map((weight) => document.fonts.load(`${weight} 20px ${family}`).catch(() => [])),
  ]);
  const shapes = collection.features.flatMap((feature) => shapeOf(feature) ?? []);
  const turns = keys.some(({ bearing }) => Math.abs(bearing) >= LAID_BEARING);

  const colors = new Map<string, Map<string, Rgb>>();
  const colorsOf = (view: View, frame: HistoryFrame, byRank: boolean) => {
    const key = `${view.domainId}/${view.indicatorId}/${frame.year}/${byRank}`;
    let known = colors.get(key);
    if (!known) colors.set(key, (known = new Map(Object.entries(scoresOf(view, frame, byRank)).map(([code, score]) => [code, colorOf(score, view.indicator?.neutral ? NEUTRAL_STOPS : STOPS)]))));
    return known;
  };

  /** Cut with an ellipsis when it does not fit */
  const fitted = (text: string, room: number) => {
    if (ctx.measureText(text).width <= room) return text;
    let cut = text;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > room) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
  };
  const write = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') => {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  };
  const flag = (code: string, x: number, y: number, width: number) => {
    const image = flags.get(code);
    if (!image) return 0;
    const height = Math.round(width * 0.7);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y - height / 2, width, height, 2);
    ctx.clip();
    const scale = Math.max(width / image.width, height / image.height);
    ctx.drawImage(image, x + (width - image.width * scale) / 2, y - (image.height * scale) / 2, image.width * scale, image.height * scale);
    ctx.restore();
    return width + 8;
  };
  /** The circle only grows, for the digits that turn not to make it tremble */
  const widest = new Map<string, number>();
  const circle = (id: string, x: number, y: number, width: number, height: number) => {
    const wide = Math.max(widest.get(id) ?? 0, width);
    widest.set(id, wide);
    ctx.save();
    ctx.translate(x - (wide - width) / 2, y);
    ctx.strokeStyle = PEN;
    ctx.lineWidth = 2.5;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(circlePath(id, wide, height, true)));
    ctx.restore();
  };

  const drawMap = (year: number, bottom: number) => {
    const { nav, frame: room } = stackAt(year);
    const view = views.get(viewKey(nav))!;
    const byRank = isRankMap(nav);
    const at = indexAt(view.frames, year);
    const [now, next] = [view.frames[at]!, view.frames[at + 1]];
    const share = next ? Math.max(0, Math.min(1, (year - now.year) / (next.year - now.year))) : 0;
    const [from, to] = [colorsOf(view, now, byRank), next && colorsOf(view, next, byRank)];

    const pose = poseAt(keys, year >= last ? Infinity : year);
    const free = { width: WIDTH, height: HEIGHT - HEAD - bottom };
    // All that was visible there is visible here
    const zoom = pose.zoom + Math.log2(Math.min(free.width / room.width, free.height / room.height));
    const scale = worldPx(zoom) / UNIT;
    const bearing = turns ? upright(pose.bearing) : halfTurn(pose.bearing);
    const center = { x: pose.x * UNIT, y: pose.y * UNIT };
    const reach = Math.hypot(WIDTH, HEIGHT) / scale;

    ctx.save();
    ctx.translate(WIDTH / 2, HEAD + free.height / 2);
    ctx.rotate((-bearing * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OCEAN;
    ctx.lineWidth = Math.max(0.35, Math.min(1.4, 0.4 + zoom * 0.2)) / scale;
    // The world goes on at its sides
    const whole = Math.floor(pose.x);
    let chosen: Array<() => void> = [];
    for (const turn of [whole - 1, whole, whole + 1]) {
      ctx.save();
      ctx.translate(turn * UNIT - center.x, -center.y);
      for (const shape of shapes) {
        const { code, x, y, radius } = shape;
        if (Math.hypot(turn * UNIT + x - center.x, y - center.y) > reach + radius) continue;
        const path = pathAt(shape, zoom);
        const color = from.get(code) ?? NO_DATA;
        const shown = to && share > 0 ? mix(color, to.get(code) ?? NO_DATA, share) : color;
        ctx.fillStyle = `rgb(${shown.map(Math.round).join()})`;
        ctx.fill(path, 'evenodd');
        ctx.stroke(path);
        if (code !== nav.countryCode) continue;
        chosen = [...chosen, () => {
          ctx.save();
          ctx.translate(turn * UNIT - center.x, -center.y);
          ctx.strokeStyle = '#FFFFFF';
          // Further out, it would hide a small country
          ctx.lineWidth = Math.max(1.1, Math.min(2.25, 1 + zoom * 0.45)) / scale;
          ctx.stroke(path);
          ctx.restore();
        }];
      }
      ctx.restore();
    }
    chosen.forEach((outline) => outline());
    ctx.restore();
  };

  const shade = (top: number, bottom: number, isUp: boolean) => {
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(isUp ? 0 : 1, 'rgba(11, 18, 25, 0.96)');
    gradient.addColorStop(isUp ? 0.7 : 0.3, 'rgba(11, 18, 25, 0.8)');
    gradient.addColorStop(isUp ? 1 : 0, 'rgba(11, 18, 25, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, top, WIDTH, bottom - top);
  };

  const drawHead = (title: string, year: number) => {
    shade(0, HEAD + 14, true);
    font(17, 600);
    write(fitted(title, WIDTH - 2 * PAD), WIDTH / 2, 28, INK, 'center');
    font(50, 800);
    write(String(Math.min(last, Math.floor(year + 0.02))), WIDTH / 2, 78, INK, 'center');
    if (first === last) return;
    const [from, room] = [WIDTH / 2 - 110, 220];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath(); ctx.roundRect(from, 92, room, 3, 1.5); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(from, 92, Math.max(3, room * Math.min(1, (year - first) / Math.max(1, last - first))), 3, 1.5); ctx.fill();
  };

  /** In lines about as long as one another */
  const wrapped = (text: string): string[] => {
    // Chinese and Japanese go to the next line between any two signs
    const words = text.split(/(?<=[\s\u3000-\u30FF\u4E00-\u9FFF\uFF00-\uFFEF])/u)
      .flatMap((word) => (ctx.measureText(word).width > NOTE_WIDTH ? [...word] : word));
    const fill = (room: number) => words.reduce<string[]>((lines, word) => {
      const line = lines[lines.length - 1];
      if (line !== undefined && ctx.measureText((line + word).trimEnd()).width <= room) return [...lines.slice(0, -1), line + word];
      return [...lines, word];
    }, []);
    const { length: count } = fill(NOTE_WIDTH);
    let room = NOTE_WIDTH;
    while (room > 60 && fill(room - 10).length === count) room -= 10;
    return fill(room).map((line) => line.trim());
  };
  /** What the author of the recording says of a year, always signed as such */
  const drawNote = ({ year, text }: Note, opacity: number) => {
    const [line, top] = [20, HEAD + 6];
    font(15.5, 600);
    const lines = wrapped(text);
    let wide = Math.max(...lines.map((part) => ctx.measureText(part).width));
    const signature = `${year} · ${ui('videoNoteAuthor', locale)}`;
    font(11);
    wide = Math.max(wide, ctx.measureText(signature).width) + 28;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = 'rgba(11, 18, 25, 0.9)';
    ctx.beginPath(); ctx.roundRect((WIDTH - wide) / 2, top, wide, lines.length * line + 32, 10); ctx.fill();
    write(signature, WIDTH / 2, top + lines.length * line + 22, FAINT, 'center');
    font(15.5, 600);
    lines.forEach((part, i) => write(part, WIDTH / 2, top + 21 + i * line, INK, 'center'));
    ctx.restore();
  };

  const drawCode = ({ size, isDark }: Code, top: number) => {
    const side = size + 2 * QR.margin;
    const px = Math.floor((QR.room * SCALE) / side);
    const [x, y] = [WIDTH * SCALE - PAD * SCALE - side * px, Math.round((top + (IMAGE_FOOT - (side * px) / SCALE) / 2) * SCALE)];
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.roundRect(x, y, side * px, side * px, 2 * px); ctx.fill();
    ctx.fillStyle = OCEAN;
    for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
      if (isDark(row, column)) ctx.fillRect(x + (column + QR.margin) * px, y + (row + QR.margin) * px, px, px);
    }
    ctx.restore();
  };

  const drawFoot = (view: View, frame: HistoryFrame, byRank: boolean) => {
    const top = HEIGHT - FOOT;
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, top, WIDTH, FOOT);
    const width = 220;
    font(10.5);
    write(byRank ? ui('rank', locale) : view.indicator ? t(view.indicator.unitLabel, locale) : ui('score100', locale), PAD, top + 14, FAINT);
    const gradient = ctx.createLinearGradient(PAD, 0, PAD + width, 0);
    for (const [at, color] of view.indicator?.neutral ? NEUTRAL_COLOR_STOPS : MAP_COLOR_STOPS) gradient.addColorStop(at / 100, color);
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.roundRect(PAD, top + 20, width, 7, 2); ctx.fill();
    const ranked = Object.values(frame.scores).filter((score) => score !== -1).length;
    for (const { at, label } of legendTicks(view.indicator, byRank ? ranked : null, locale)) {
      write(label, PAD + (width * at) / 100, top + 40, FAINT, at === 0 ? 'left' : at === 100 ? 'right' : 'center');
    }
    font(12, 600);
    if (!code) { write(SITE, WIDTH - PAD, top + 28, INK, 'right'); return; }
    font(17, 600);
    write('Barometr', PAD, top + 76, INK);
    font(13);
    write(SITE, PAD, top + 95, FAINT);
    drawCode(code, top);
  };

  const OTHER = 20;
  const cardHeight = (card: Card) => 80 + card.others.length * OTHER;
  const panel = (top: number, height: number) => {
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, top + height / 2, WIDTH, HEIGHT - top);
    ctx.fillStyle = PANEL;
    ctx.beginPath();
    ctx.roundRect(8, top, WIDTH - 16, height - 4, 10);
    ctx.fill();
  };
  const drawCard = (card: Card, top: number) => {
    panel(top, cardHeight(card));
    const left = PAD + 4;
    const x = left + flag(card.code, left, top + 21, 24);
    font(17, 600);
    write(fitted(card.name, WIDTH - PAD - 4 - x), x, top + 27, INK);
    font(23, 800);
    const [value, wide] = [card.value, ctx.measureText(card.value).width];
    const right = WIDTH - PAD - 4;
    // A long unit leaves less room for the rank
    font(16, 600);
    const rankWide = ctx.measureText(card.rank).width;
    font(23, 800);
    const shrink = Math.min(1, (right - left - rankWide - 24) / wide);
    font(23 * shrink, 800);
    write(value, left, top + 58, INK);
    if (card.circled.value) circle('value', left, top + 36, wide * shrink, 28);
    font(16, 600);
    write(card.rank, right, top + 57, card.circled.rank ? INK : FAINT, 'right');
    if (card.circled.rank && card.rank) circle('rank', right - rankWide, top + 40, rankWide, 24);
    card.others.forEach(({ label, text }, i) => {
      const y = top + 89 + i * OTHER;
      font(13, 600);
      const room = ctx.measureText(text).width;
      write(text, right, y, PEN, 'right');
      font(13);
      write(fitted(label, right - left - room - 12), left, y, FAINT);
    });
  };
  const drawRows = (rows: Row[], view: View, frame: HistoryFrame, byRank: boolean, top: number) => {
    panel(top, ROWS * ROW + 16);
    const color = colorsOf(view, frame, byRank);
    rows.forEach((row, i) => {
      const y = top + 8 + ROW * (i + 0.5) - 1;
      if (row.isChosen) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath(); ctx.roundRect(12, y - ROW / 2, WIDTH - 24, ROW, 5); ctx.fill();
      }
      font(13, 600);
      write(String(row.rank), PAD + 26, y + 5, FAINT, 'right');
      ctx.fillStyle = `rgb(${(color.get(row.code) ?? NO_DATA).map(Math.round).join()})`;
      ctx.beginPath(); ctx.roundRect(PAD + 34, y - 6, 4, 12, 2); ctx.fill();
      const x = PAD + 46 + flag(row.code, PAD + 46, y, 18);
      const room = ctx.measureText(row.figure).width;
      write(row.figure, WIDTH - PAD - 4, y + 5, INK, 'right');
      font(13, row.isChosen ? 600 : 400);
      write(fitted(row.name, WIDTH - PAD - x - room - 16), x, y + 5, INK);
    });
  };

  let height = -1;
  let drawn = '';
  let noted: { note: Note; from: number } | null = null;
  const draw = (image: number) => {
    const year = Math.min(last, yearOf(image));
    const { nav } = stackAt(year);
    const view = views.get(viewKey(nav))!;
    const frame = view.frames[indexAt(view.frames, year)]!;
    const byRank = isRankMap(nav);
    const card = nav.ranking ? null : cardOf(story, view, frame, nav, year);
    const rows = nav.ranking ? rankingOf(image) : null;
    const wanted = rows ? ROWS * ROW + 16 : card ? cardHeight(card) : 0;
    height = height < 0 ? wanted : wanted + (height - wanted) * Math.exp(-1000 / FPS / EASE_MS);

    const note = noteOf(image);
    if (!note) noted = null;
    else if (noted?.note.year !== note.year) noted = { note, from: image };
    const opacity = still !== undefined ? 1 : noted ? Math.min(1, ((image - noted.from + 1) * 1000) / FPS / NOTE_FADE_MS) : 0;

    // The start, the pauses and the end stand still
    const state = `${year}/${height.toFixed(2)}/${note?.year ?? ''}/${opacity}`;
    if (state === drawn) return;
    drawn = state;

    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.direction = localeInfo(locale).dir;
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawMap(year, FOOT + height);
    drawHead(view.title, year);
    if (rows) drawRows(rows, view, frame, byRank, HEIGHT - FOOT - height);
    else if (card) drawCard(card, HEIGHT - FOOT - height);
    drawFoot(view, frame, byRank);
    if (note) drawNote(note, opacity);
  };
  return { canvas, length, draw };
}
