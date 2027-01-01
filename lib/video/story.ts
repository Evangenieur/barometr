/** What a video shows: the recording of the visitor if there is one, else the years of the map as it stands */
import { computeRawValueMap, computeScoreMap, getCountryRank, getRankedCountries } from '@/lib/aggregate';
import { getDomain } from '@/lib/domains/registry';
import { hasHistory, loadFrames } from '@/lib/history';
import { loadCatalog } from '@/lib/i18n/catalog';
import { COMPARE_COLORS, comparedIn } from '@/lib/compare';
import { dialCurve } from '@/lib/dialCurve';
import { readNav } from '@/lib/mapMemory';
import { circlesRank, isRowMark, markOfView } from '@/lib/marks';
import { ensureMix, markMember } from '@/lib/mix';
import { restingBearing } from '@/lib/orientation';
import { decodeReplay } from '@/lib/replay/codec';
import { recorder } from '@/lib/replay/recorder';
import { placesAmong, rankScore } from '@/lib/standing';
import { countryName } from '@/lib/utils/countries';
import { formatChange, formatHeadline, formatValue, ordinalSuffix } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import { sharedRecording } from '@/lib/video/qr';
import type { IndicatorDefinition, Locale, NavState } from '@/lib/domains/types';
import type { HistoryFrame } from '@/lib/history';
import type { Replay } from '@/lib/replay/codec';
import type { Curve } from '@/lib/curve';
import type { Place } from '@/lib/replay/recorder';
import type { Place as Podium } from '@/lib/standing';

export interface Row { code: string; name: string; rank: number; figure: string; isChosen: boolean; tone: string | undefined }
export interface Figure { label: string; text: string }

/** One map, with all its years */
export interface View {
  title: string;
  indicator: IndicatorDefinition | undefined;
  frames: HistoryFrame[];
  domainId: string | null;
  indicatorId: string | null;
}

export interface Story {
  replay: Replay;
  /** By key of the view: see viewKey */
  views: Map<string, View>;
  /** The years of each circled figure of another map */
  others: Map<string, HistoryFrame[]>;
  first: number;
  last: number;
  locale: Locale;
  /** For an image: the only year to draw */
  still?: number;
}

/** What the page shows at this moment; the page sets it. The year is the one on the dial, or of the figures of a map without a past. */
export const onScreen: { current: (() => { nav: NavState; year: number; place: Place | null }) | null } = { current: null };

export const viewKey = ({ domainId, indicatorId }: Pick<NavState, 'domainId' | 'indicatorId'>): string => `${domainId ?? ''}/${indicatorId ?? ''}`;

/** The map on screen has past years, without which there is nothing to film */
export function canFilm(): boolean {
  const { domainId, indicatorId } = readNav(window.location.search);
  return hasHistory(domainId, indicatorId);
}

function recorded(): Replay | null {
  const replay = decodeReplay(sharedRecording());
  if (!replay) return null;
  const last = replay.keys[replay.keys.length - 1]!;
  // As the site shows it: a map nearly straight ends up straight
  return { ...replay, keys: [...replay.keys.slice(0, -1), { ...last, bearing: restingBearing(last.bearing, true) }] };
}

/** Today's figures alone, for a map without a past */
function currentFrame(domainId: string | null, indicatorId: string | null, year: number): HistoryFrame {
  const scores = computeScoreMap(domainId, indicatorId);
  return {
    year, scores, rawValues: indicatorId === null ? {} : computeRawValueMap(indicatorId), valueYears: {},
    countries: Object.values(scores).filter((score) => score !== -1).length, older: 0,
  };
}

/** The view on screen, for an image */
export async function readScreen(locale: Locale): Promise<Story> {
  const screen = onScreen.current?.();
  if (!screen?.place) throw new Error('No map to draw');
  const { nav, year, place } = screen;
  const notes = recorder.notes().filter((note) => note.year === year);
  await loadCatalog(locale);
  return { ...await gather({ stacks: [{ year, nav, frame: place.frame }], keys: [{ ...place.pose, year }], rests: [], notes }, locale, year), still: year };
}

/** The animation, for a video */
export async function readStory(locale: Locale): Promise<Story> {
  // Read at once: the page goes on behind
  const nav = readNav(window.location.search);
  const { place } = recorder;
  let replay = recorded();
  if (!replay && !place) throw new Error('No map to film');
  replay ??= { stacks: [{ year: 0, nav, frame: place!.frame }], keys: [{ ...place!.pose, year: 0 }], rests: [], notes: [] };

  await loadCatalog(locale);
  return gather(replay, locale, null);
}

async function gather(replay: Replay, locale: Locale, still: number | null): Promise<Story> {
  const framesOf = async (domainId: string | null, indicatorId: string | null) =>
    (still === null || hasHistory(domainId, indicatorId) ? loadFrames(domainId, indicatorId) : [currentFrame(domainId, indicatorId, still)]);
  const views = new Map<string, View>();
  const others = new Map<string, HistoryFrame[]>();
  for (const { nav: { domainId, indicatorId, countryCode, marks } } of replay.stacks) {
    const key = viewKey({ domainId, indicatorId });
    if (!views.has(key)) {
      ensureMix(domainId);
      const domain = getDomain(domainId ?? '')?.definition;
      const indicator = domain?.indicators.find((i) => i.id === indicatorId);
      const title = indicator ? t(indicator.label, locale) : domain ? t(domain.label, locale) : ui('globalScore', locale);
      views.set(key, { title, indicator, frames: await framesOf(domainId, indicatorId), domainId, indicatorId });
    }
    if (countryCode === null) continue;
    for (const mark of marks) {
      const member = markMember(mark);
      if (!member || others.has(mark) || mark === markOfView(domainId, indicatorId) || !(isRowMark(mark) || mark === 'global')) continue;
      const ids = [member.domain?.id ?? null, member.indicator?.id ?? null] as const;
      if (hasHistory(...ids)) others.set(mark, await loadFrames(...ids));
    }
  }
  if (still !== null) {
    // Without a past, a figure of today would pass for one of that year
    const { frames } = [...views.values()][0]!;
    const isLatest = still >= frames[frames.length - 1]!.year;
    for (const mark of replay.stacks[0]!.nav.marks) {
      const member = markMember(mark);
      const ids = [member?.domain?.id ?? null, member?.indicator?.id ?? null] as const;
      if (isLatest && member && !others.has(mark) && !hasHistory(...ids)) others.set(mark, [currentFrame(...ids, still)]);
    }
  }
  const start = views.get(viewKey(replay.stacks[0]!.nav))!.frames;
  const end = views.get(viewKey(replay.stacks[replay.stacks.length - 1]!.nav))!.frames;
  return { replay, views, others, first: start[0]!.year, last: end[end.length - 1]!.year, locale };
}

/** Not every year has an edition: the one before stands for it */
export const indexAt = (frames: HistoryFrame[], year: number): number => Math.max(0, frames.findLastIndex((frame) => frame.year <= year + 0.02));
/** The latest year has figures of its own, more complete */
const pastOf = (frames: HistoryFrame[], frame: HistoryFrame) => (frame === frames[frames.length - 1] ? undefined : frame);

/** What the colours of the map follow: the scores, or the ranks when one is circled */
export function isRankMap(nav: NavState): boolean {
  return nav.countryCode !== null && circlesRank(nav.marks, nav.showsValues, markOfView(nav.domainId, nav.indicatorId));
}
export function scoresOf(view: View, frame: HistoryFrame, byRank: boolean): Record<string, number> {
  if (!byRank) return frame.scores;
  const past = pastOf(view.frames, frame);
  return Object.fromEntries(Object.entries(frame.scores).map(([code, score]) =>
    [code, rankScore(getCountryRank(code, view.domainId, view.indicatorId, past)) ?? score]));
}

const withUnit = (value: number, indicator: IndicatorDefinition, locale: Locale) => `${formatValue(value, locale)} ${t(indicator.unitLabel, locale)}`;
const noData = (locale: Locale) => ui('noData', locale);

/** What the graduations of the dial rise to */
export function curveIn(view: View, nav: NavState): Curve | null {
  const { countryCode: code } = nav;
  const { domainId, indicatorId, indicator, frames } = view;
  return code === null ? null : dialCurve(frames, { domainId, indicatorId, code, compared: comparedIn(nav), isRankMap: isRankMap(nav), isNeutral: indicator?.neutral === true });
}

/** One of the countries side by side */
export interface Rival {
  code: string;
  name: string;
  tone: string;
  isMain: boolean;
  value: string;
  /** From the one of the panel */
  gap: string;
  rank: string;
  total: string;
  /** Among themselves */
  place: Podium | null;
}

/** From there on, a decimal says nothing: as in their panel */
const BIG = 1000;

function rivalsOf(view: View, frame: HistoryFrame, nav: NavState, locale: Locale): Rival[] {
  const codes = comparedIn(nav);
  const { indicator, frames, domainId, indicatorId } = view;
  const rows = codes.map((code) => {
    const score = frame.scores[code] ?? -1;
    return {
      code,
      figure: (indicator ? frame.rawValues[code] : score === -1 ? undefined : score) ?? null,
      position: getCountryRank(code, domainId, indicatorId, pastOf(frames, frame)),
    };
  });
  const own = rows.find(({ code }) => code === nav.countryCode)?.figure ?? null;
  const places = placesAmong(rows.map(({ position }) => position?.rank ?? null));
  const rankOf = ({ position }: (typeof rows)[number]) => position?.rank ?? Infinity;
  return rows.map((row, i) => ({ ...row, place: places[i]!, tone: COMPARE_COLORS[i]! }))
    .sort((a, b) => rankOf(a) - rankOf(b) || 0)
    .map(({ code, figure, position, place, tone }) => ({
      code,
      name: countryName(code, code, locale),
      tone,
      isMain: code === nav.countryCode,
      value: figure === null ? '–' : (Math.abs(figure) < BIG ? formatHeadline : formatValue)(figure, locale),
      gap: code === nav.countryCode || figure === null || own === null ? '' : formatChange(figure - own, locale) ?? '=',
      rank: position ? String(position.rank) : '',
      // The invisible mark keeps the bar on the left in right-to-left text
      total: position ? `\u200e/${position.total}` : '',
      place: indicator?.neutral ? null : place,
    }));
}

export interface Card {
  code: string;
  name: string;
  /** The main figure: a value, or a score */
  value: string;
  rank: string;
  circled: { value: boolean; rank: boolean };
  others: Figure[];
  /** In the order of their ranks; none when it is alone */
  rivals: Rival[];
}

const MAX_OTHERS = 3;

export function cardOf(story: Story, view: View, frame: HistoryFrame, nav: NavState, year: number): Card | null {
  const { countryCode: code, marks, showsValues } = nav;
  if (code === null) return null;
  const { locale } = story;
  const { indicator, frames, domainId, indicatorId } = view;
  const raw = frame.rawValues[code];
  const score = frame.scores[code] ?? -1;
  const position = getCountryRank(code, domainId, indicatorId, pastOf(frames, frame));
  const rivals = rivalsOf(view, frame, nav, locale);
  const own = markOfView(domainId, indicatorId);
  const isOwn = own !== null && marks.includes(own);
  const others = marks.flatMap((mark): Figure[] => {
    const past = story.others.get(mark);
    const member = markMember(mark);
    if (!past || !member || mark === own) return [];
    const { domain, indicator: other } = member;
    const at = past[indexAt(past, year)]!;
    const label = other ? t(other.label, locale) : domain ? t(domain.label, locale) : ui('globalScore', locale);
    if (past[0]!.year > year + 0.02) return [{ label, text: noData(locale) }];
    if (!showsValues) {
      const place = getCountryRank(code, domain?.id ?? null, other?.id ?? null, pastOf(past, at));
      return [{ label, text: place ? `${place.rank}${ordinalSuffix(place.rank, locale)} / ${place.total}` : noData(locale) }];
    }
    const [value, points] = [at.rawValues[code], at.scores[code] ?? -1];
    return [{ label, text: other ? (value === undefined ? noData(locale) : withUnit(value, other, locale)) : points === -1 ? noData(locale) : `${points}/100` }];
  }).slice(rivals.length > 3 ? 1 - MAX_OTHERS : -MAX_OTHERS);
  return {
    code,
    name: countryName(code, code, locale),
    value: indicator ? (raw === undefined ? noData(locale) : withUnit(raw, indicator, locale)) : score === -1 ? noData(locale) : `${score}/100`,
    rank: position ? ui('rankOf', locale, { rank: `${position.rank}${ordinalSuffix(position.rank, locale)}`, total: position.total }) : '',
    circled: {
      value: marks.includes('value') || marks.includes('score') || (isOwn && showsValues),
      rank: marks.includes('rank') || (isOwn && !showsValues),
    },
    // Beside others, whose it is must be said
    others: rivals.length === 0 ? others : others.map(({ label, text }) => ({ label: `${countryName(code, code, locale)} · ${label}`, text })),
    rivals,
  };
}

/** The rows of the ranking in sight: around the country followed, or from the one at the top of the panel */
export function rowsOf(story: Story, view: View, frame: HistoryFrame, nav: NavState, count: number): Row[] {
  const { locale } = story;
  const ranked = getRankedCountries(view.domainId, view.indicatorId, pastOf(view.frames, frame));
  const chosen = ranked.findIndex(({ geoCode }) => geoCode === nav.countryCode);
  const top = /^r(\d+)\./.exec(nav.scroll ?? '');
  const from = nav.scroll?.startsWith('f.') && chosen !== -1 ? chosen - (count >> 1) : top ? Number(top[1]) : 0;
  const start = Math.max(0, Math.min(from, ranked.length - count));
  return ranked.slice(start, start + count).map((row) => ({
    code: row.geoCode,
    name: countryName(row.geoCode, row.geoName, locale),
    rank: row.rank,
    figure: view.indicator && row.rawValue !== undefined ? formatValue(row.rawValue, locale) : String(row.score),
    isChosen: row.geoCode === nav.countryCode,
    tone: COMPARE_COLORS[comparedIn(nav).indexOf(row.geoCode)],
  }));
}
