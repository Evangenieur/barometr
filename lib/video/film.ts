/**
 * Draws a story image by image, for a video: the countries, the year, the figures of the country or the ranking.
 * Nothing here depends on the clock nor on the screen: a slow phone takes longer, and makes the same video.
 */
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { legendTicks } from '@/components/map/MapLegend';
import { PlaceMark } from '@/components/ui/PlaceIcon';
import { dueAt, yearAt } from '@/lib/clock';
import { COMPARE_COLORS, SHADE, SHADE_MS, comparedIn } from '@/lib/compare';
import { loadCountryShapes } from '@/lib/countryShapes';
import { HELD, INK as TICK, SLIDE_MS, shapeOf as dialOf, slide } from '@/lib/dialShape';
import { localeInfo } from '@/lib/i18n/locales';
import { circlePath } from '@/lib/marks';
import { yOfLat } from '@/lib/mapMargins';
import { noteAt } from '@/lib/notes';
import { poseAt, worldPx } from '@/lib/replay/path';
import { BAND_COLORS, MAP_COLOR_STOPS, NEUTRAL_COLOR_STOPS } from '@/lib/scoring';
import { t, ui } from '@/lib/utils/i18n';
import { SITE } from '@/lib/video/qr';
import { cardOf, curveIn, indexAt, isRankMap, rowsOf, scoresOf, viewKey } from '@/lib/video/story';
import type { HistoryFrame } from '@/lib/history';
import type { Note } from '@/lib/notes';
import type { Shape as Dial } from '@/lib/dialShape';
import type { NavState } from '@/lib/domains/types';
import type { Place } from '@/lib/standing';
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
/** Under the year, when a country is chosen: the graduations of the dial, all the years in sight */
const CURVE = { room: 40, left: 24, top: 96, foot: 134, least: 4 };
const FILM_FOOT = 52;
const IMAGE_FOOT = 116;
/** The QR code: whole pixels, for its squares to stay sharp, and the margin its reading needs */
const QR = { room: 104, margin: 4 };
const ROWS = 7;
const ROW = 21;
/** One of the countries side by side, and the line of titles over them */
const RIVAL = 27;
const RIVAL_TITLES = 20;
/** Ends of its figures, from the right */
const GAP_END = 76;
const VALUE_END = 142;
const PLACE_PX = 16;
const LAID_BEARING = 60;
const NOTE_WIDTH = 330;
const NOTE_FADE_MS = 250;

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
type Stops = ReadonlyArray<readonly [at: number, color: Rgb]>;
const [STOPS, NEUTRAL_STOPS] = [MAP_COLOR_STOPS, NEUTRAL_COLOR_STOPS].map((stops): Stops => stops.map(([at, color]) => [at, rgb(color)])) as [Stops, Stops];
const DIMMED = rgb(OCEAN);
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

/** A cup, or the mark of the last one: the same drawings as in the panels */
async function loadMark(place: Place, locale: Story['locale']): Promise<HTMLImageElement | null> {
  const holder = document.createElement('div');
  const root = createRoot(holder);
  flushSync(() => root.render(createElement(PlaceMark, { place, size: PLACE_PX * 4, locale })));
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(holder.firstChild!))}`;
  root.unmount();
  try { await image.decode(); return image; } catch { return null; }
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
  const codes = new Set(stacks.flatMap(({ nav }) => [nav.countryCode ?? [], comparedIn(nav)].flat()));
  for (let image = 0; image < length; image += 3) rankingOf(image).forEach(({ code }) => codes.add(code));
  const flags = new Map<string, ImageBitmap | null>();
  const marks = new Map<Place, HTMLImageElement | null>();
  const needed: Place[] = stacks.some(({ nav }) => comparedIn(nav).length > 0) ? [1, 2, 3, 'last'] : [];
  const [collection] = await Promise.all([
    loadCountryShapes(),
    ...[...codes].map(async (code) => { flags.set(code, await loadFlag(code)); }),
    ...needed.map(async (place) => { marks.set(place, await loadMark(place, locale)); }),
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
    // By size too: a card of one country has larger figures than the rows of several
    const key = `${id}/${height}`;
    const wide = Math.max(widest.get(key) ?? 0, width);
    widest.set(key, wide);
    ctx.save();
    ctx.translate(x - (wide - width) / 2, y);
    ctx.strokeStyle = PEN;
    ctx.lineWidth = 2.5;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(circlePath(id, wide, height, true)));
    ctx.restore();
  };

  /** How far each country has stepped back around those chosen, from 0 to 1 */
  const dims = new Map<string, number>();
  const chosenIn = (nav: NavState) => (comparedIn(nav).length > 0 ? comparedIn(nav) : nav.countryCode === null ? [] : [nav.countryCode]);
  const dim = (nav: NavState, isFirst: boolean) => {
    const chosen = chosenIn(nav);
    const step = isFirst ? 1 : 1000 / FPS / SHADE_MS;
    for (const { code } of shapes) {
      const [was, to] = [dims.get(code) ?? 0, chosen.length > 0 && !chosen.includes(code) ? 1 : 0];
      dims.set(code, was < to ? Math.min(to, was + step) : Math.max(to, was - step));
    }
  };

  const drawMap = (year: number, head: number, bottom: number) => {
    const { nav, frame: room } = stackAt(year);
    const view = views.get(viewKey(nav))!;
    const codes = chosenIn(nav);
    const byRank = isRankMap(nav);
    const at = indexAt(view.frames, year);
    const [now, next] = [view.frames[at]!, view.frames[at + 1]];
    const share = next ? Math.max(0, Math.min(1, (year - now.year) / (next.year - now.year))) : 0;
    const [from, to] = [colorsOf(view, now, byRank), next && colorsOf(view, next, byRank)];

    const pose = poseAt(keys, year >= last ? Infinity : year);
    const free = { width: WIDTH, height: HEIGHT - head - bottom };
    // All that was visible there is visible here
    const zoom = pose.zoom + Math.log2(Math.min(free.width / room.width, free.height / room.height));
    const scale = worldPx(zoom) / UNIT;
    const bearing = turns ? upright(pose.bearing) : halfTurn(pose.bearing);
    const center = { x: pose.x * UNIT, y: pose.y * UNIT };
    const reach = Math.hypot(WIDTH, HEIGHT) / scale;

    ctx.save();
    ctx.translate(WIDTH / 2, head + free.height / 2);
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
        const plain = to && share > 0 ? mix(color, to.get(code) ?? NO_DATA, share) : color;
        const shown = mix(plain, DIMMED, SHADE * (dims.get(code) ?? 0));
        ctx.fillStyle = `rgb(${shown.map(Math.round).join()})`;
        ctx.fill(path, 'evenodd');
        ctx.stroke(path);
        const tone = codes.indexOf(code);
        if (tone === -1) continue;
        chosen = [...chosen, () => {
          ctx.save();
          ctx.translate(turn * UNIT - center.x, -center.y);
          ctx.strokeStyle = COMPARE_COLORS[tone] ?? COMPARE_COLORS[0];
          // Inside its own country: two neighbours each keep their side of the border
          ctx.clip(path, 'evenodd');
          ctx.lineWidth = (2 * Math.max(0.85, Math.min(1.9, 0.72 + zoom * 0.14))) / scale;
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

  /** The graduations of the dial and its curves, without its wheel: from the first year to the last */
  const drawDial = ({ origin, size, shown, ticks, lines }: Dial, year: number) => {
    const { left, foot, least } = CURVE;
    const [base, rise] = [foot, foot - CURVE.top - least];
    const xOf = (i: number) => left + ((origin + i - first) * (WIDTH - 2 * left)) / (last - first);
    const now = Math.min(last, year) - origin;
    const inkOf = (row: Float32Array, i: number) => `rgb(${row[i * 3]!}, ${row[i * 3 + 1]!}, ${row[i * 3 + 2]!})`;
    const [start, end] = [Math.max(0, first - origin), Math.min(size - 1, last - origin)];
    const ahead = (i: number) => (i <= now + 0.01 ? 1 : 0.45);
    ctx.save();
    for (let i = start; i <= end; i++) {
      const [x, y] = [xOf(i), origin + i];
      const tall = 3 + (least + ticks.height[i]! * rise - 3) * ticks.rises[i]!;
      ctx.fillStyle = inkOf(ticks.rgb, i);
      ctx.globalAlpha = shown * ticks.on[i]! * ticks.strength[i]! * 0.7 * ahead(i);
      ctx.fillRect(x - 0.6, base - tall, 1.2, tall);
      if (y % 5 !== 0) continue;
      ctx.fillStyle = `rgb(${TICK.join()})`;
      ctx.globalAlpha = shown * ticks.on[i]! * 0.7;
      ctx.fillRect(x - 0.6, base + 1.5, 1.2, y % 10 === 0 ? 5 : 3);
    }
    const level = (row: Float32Array, i: number) => {
      const k = Math.floor(i);
      return base - least - (i === k ? row[k]! : row[k]! + (row[k + 1]! - row[k]!) * (i - k)) * rise;
    };
    const disc = (x: number, y: number, radius: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * Math.PI); ctx.fill();
    };
    // The needle under the lines, and the country of the panel over the others
    ctx.globalAlpha = shown * 0.9;
    ctx.fillStyle = INK;
    ctx.fillRect(xOf(now) - 0.75, CURVE.top - 2, 1.5, base - CURVE.top + 8);
    const order = [...lines].sort((a, b) => a.main - b.main);
    ctx.lineWidth = 2;
    for (const line of order) {
      for (let i = start; i <= end; i++) {
        if (line.lone[i]! > 0.01) {
          ctx.globalAlpha = shown * line.lone[i]! * ahead(i);
          disc(xOf(i), level(line.height, i), 2, inkOf(line.rgb, i));
        }
        const link = line.link[i]!;
        if (link < 0.01 || i + 1 > end) continue;
        ctx.strokeStyle = inkOf(line.rgb, i);
        const stroke = (from: number, to: number, strength: number) => {
          ctx.globalAlpha = shown * link * strength;
          ctx.beginPath(); ctx.moveTo(xOf(from), level(line.height, from)); ctx.lineTo(xOf(to), level(line.height, to)); ctx.stroke();
        };
        if (now > i && now < i + 1) { stroke(i, now, 1); stroke(now, i + 1, 0.45); } else stroke(i, i + 1, i < now ? 1 : 0.45);
      }
    }
    for (const line of order) {
      const at = Math.floor(now + 0.001);
      const isOn = now - at < 0.01 ? line.dot[at] : line.link[at]! > 0.01 ? 1 : 0;
      if (!isOn || at < start) continue;
      ctx.globalAlpha = shown * (line.link[at]! > 0 && line.link[at]! <= HELD && now > at + 0.01 ? HELD : 1);
      disc(xOf(now), level(line.height, Math.min(now, size - 1)), 4.2, OCEAN);
      disc(xOf(now), level(line.height, Math.min(now, size - 1)), 3, inkOf(line.rgb, at));
    }
    ctx.restore();
  };

  const drawHead = (title: string, year: number, dial: Dial, head: number) => {
    shade(0, head + 14, true);
    font(17, 600);
    write(fitted(title, WIDTH - 2 * PAD), WIDTH / 2, 28, INK, 'center');
    font(50, 800);
    write(String(Math.min(last, Math.floor(year + 0.02))), WIDTH / 2, 78, INK, 'center');
    if (first === last) return;
    if (dial.shown > 0) {
      drawDial(dial, year);
      ctx.save();
      ctx.globalAlpha = dial.shown;
      font(11);
      write(String(first), CURVE.left, 84, FAINT);
      write(String(last), WIDTH - CURVE.left, 84, FAINT, 'right');
      ctx.restore();
    }
    if (dial.shown > 0.99) return;
    ctx.save();
    ctx.globalAlpha = 1 - dial.shown;
    const [from, room] = [WIDTH / 2 - 110, 220];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath(); ctx.roundRect(from, 92, room, 3, 1.5); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(from, 92, Math.max(3, room * Math.min(1, (year - first) / Math.max(1, last - first))), 3, 1.5); ctx.fill();
    ctx.restore();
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
  const drawNote = ({ text }: Note, opacity: number, head: number) => {
    const [line, top] = [20, head + 6];
    font(15.5, 600);
    const lines = wrapped(text);
    let wide = Math.max(...lines.map((part) => ctx.measureText(part).width));
    const signature = ui('videoNoteAuthor', locale);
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
  const cardHeight = (card: Card) => (card.rivals.length > 0 ? RIVAL_TITLES + card.rivals.length * RIVAL + 10 + (card.others.length > 0 ? 4 : 0) : 80) + card.others.length * OTHER;
  const panel = (top: number, height: number) => {
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, top + height / 2, WIDTH, HEIGHT - top);
    ctx.fillStyle = PANEL;
    ctx.beginPath();
    ctx.roundRect(8, top, WIDTH - 16, height - 4, 10);
    ctx.fill();
  };
  /** The circled figures of other maps, from that line on */
  const drawOthers = (card: Card, from: number) => card.others.forEach(({ label, text }, i) => {
    const [left, right, y] = [PAD + 4, WIDTH - PAD - 4, from + i * OTHER];
    font(13, 600);
    const room = ctx.measureText(text).width;
    write(text, right, y, PEN, 'right');
    font(13);
    write(fitted(label, right - left - room - 12), left, y, FAINT);
  });
  /** Where the row of each country stands: it slides when they change places */
  const rowAt = new Map<string, number>();
  const drawRivals = ({ rivals, circled, ...card }: Card, top: number) => {
    panel(top, cardHeight({ rivals, circled, ...card }));
    const [left, right] = [PAD + 4, WIDTH - PAD - 4];
    font(10.5);
    write(ui('gap', locale), right - GAP_END, top + 15, FAINT, 'right');
    write(ui('rank', locale), right, top + 15, FAINT, 'right');
    // The one of the panel over those it passes
    for (const { code, name, tone, isMain, value, gap, rank, total, place } of [...rivals].sort((a, b) => Number(a.isMain) - Number(b.isMain))) {
      const y = top + RIVAL_TITLES + RIVAL * (rowAt.get(code)! + 0.5);
      ctx.fillStyle = isMain ? '#1F2A37' : PANEL;
      ctx.beginPath(); ctx.roundRect(12, y - RIVAL / 2 + 1, WIDTH - 24, RIVAL - 2, 5); ctx.fill();
      ctx.fillStyle = tone;
      ctx.beginPath(); ctx.roundRect(12, y - 8, 4, 16, 2); ctx.fill();
      let x = left + 2;
      const mark = place !== null ? marks.get(place) : null;
      if (mark) ctx.drawImage(mark, x, y - PLACE_PX / 2, PLACE_PX, PLACE_PX);
      if (rivals.some((rival) => rival.place !== null)) x += PLACE_PX + 7;
      x += flag(code, x, y, 20);
      font(17, 700);
      const wide = ctx.measureText(value).width;
      write(value, right - VALUE_END, y + 6, INK, 'right');
      if (isMain && circled.value) circle('value', right - VALUE_END - wide, y - 11, wide, 22);
      font(14, isMain ? 600 : 400);
      write(fitted(name, right - VALUE_END - wide - 12 - x), x, y + 5, INK);
      font(13);
      write(gap, right - GAP_END, y + 5, FAINT, 'right');
      font(11);
      const totalWide = ctx.measureText(total).width;
      write(total, right, y + 5, FAINT, 'right');
      font(14, 600);
      const rankWide = ctx.measureText(rank).width;
      write(rank, right - totalWide, y + 5, INK, 'right');
      if (isMain && circled.rank && rank) circle('rank', right - totalWide - rankWide, y - 11, rankWide + totalWide, 22);
    }
    drawOthers({ rivals, circled, ...card }, top + RIVAL_TITLES + rivals.length * RIVAL + 19);
  };
  const drawCard = (card: Card, top: number) => {
    if (card.rivals.length > 0) { drawRivals(card, top); return; }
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
    drawOthers(card, top + 89);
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
      if (row.tone) {
        ctx.fillStyle = row.tone;
        ctx.beginPath(); ctx.roundRect(12, y - 7, 4, 14, 2); ctx.fill();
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

  /** The dial, sliding from one set of countries or one map to another */
  let dial = dialOf(views.get(viewKey(stacks[0]!.nav))!.frames, null, 0);
  let turning: { key: string; from: number; at: (time: number) => Dial } | null = null;
  const dialAt = (image: number, view: View, nav: NavState) => {
    const key = `${viewKey(nav)}/${nav.countryCode}/${comparedIn(nav).join('.')}/${isRankMap(nav)}`;
    if (turning?.key !== key) {
      const next = dialOf(view.frames, first === last ? null : curveIn(view, nav), 0);
      turning = { key, from: image, at: turning ? slide(dial, next, [first, last]) : () => next };
    }
    dial = turning.at(Math.min(1, ((image - turning.from) * 1000) / FPS / SLIDE_MS));
    return (image - turning.from) * 1000 < SLIDE_MS * FPS * 1.1 ? image : key;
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
    // As countries come, go and pass one another
    const pace = height < 0 ? 0 : Math.exp(-1000 / FPS / EASE_MS);
    const places = card?.rivals.map(({ code }, i) => {
      const at = i + ((rowAt.get(code) ?? i) - i) * pace;
      rowAt.set(code, Math.abs(at - i) < 0.01 ? i : at);
      return rowAt.get(code)!;
    }) ?? [];
    for (const code of rowAt.keys()) if (!card?.rivals.some((rival) => rival.code === code)) rowAt.delete(code);
    dim(nav, height < 0);
    const moving = dialAt(image, view, nav);
    const head = HEAD + CURVE.room * dial.shown;
    height = height < 0 ? wanted : wanted + (height - wanted) * Math.exp(-1000 / FPS / EASE_MS);

    const note = noteOf(image);
    if (!note) noted = null;
    else if (noted?.note.year !== note.year) noted = { note, from: image };
    const opacity = still !== undefined ? 1 : noted ? Math.min(1, ((image - noted.from + 1) * 1000) / FPS / NOTE_FADE_MS) : 0;

    // The start, the pauses and the end stand still
    const state = `${year}/${height.toFixed(2)}/${note?.year ?? ''}/${opacity}/${moving}/${places.map((at) => at.toFixed(2)).join()}/${[...dims.values()].reduce((sum, one) => sum + one, 0).toFixed(1)}`;
    if (state === drawn) return;
    drawn = state;

    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.direction = localeInfo(locale).dir;
    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawMap(year, head, FOOT + height);
    drawHead(view.title, year, dial, head);
    if (rows) drawRows(rows, view, frame, byRank, HEIGHT - FOOT - height);
    else if (card) drawCard(card, HEIGHT - FOOT - height);
    drawFoot(view, frame, byRank);
    if (note) drawNote(note, opacity, head);
  };
  return { canvas, length, draw };
}
