/** Image of the link previews, drawn for the view given in the address */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import * as flags from 'country-flag-icons/string/3x2';
import shareMap from '@/lib/data/share-map.json';
import { BANDS, BAND_COLORS, MAP_COLOR_STOPS, MAP_GRADIENT_CSS, WEATHER_CONFIG, getScoreColor, getWeatherBand } from '@/lib/scoring';
import { isTied } from '@/lib/standing';
import { loadCatalog } from '@/lib/i18n/catalog';
import { localeInfo, readLocale } from '@/lib/i18n/locales';
import { circlePath } from '@/lib/marks';
import { missingLabel, readShareView } from '@/lib/share';
import { drawText, needsDrawing, textWidth } from '@/lib/share-text';
import type { CircledFigure, ShareView } from '@/lib/share';
import { hasRaisedOrdinals, ordinalSuffix } from '@/lib/utils/format';
import { t, ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';
import type { ReactNode } from 'react';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIZE = { width: 1200, height: 630 };
// Same palette as tailwind.config.ts
const COLORS = { void: '#0B1219', border: '#2C3C4E', primary: '#EAF0F6', secondary: '#B4C3D2', muted: '#8397AC', pen: '#FF3344' };

const loadFonts = () =>
  Promise.all(
    ([400, 600, 700] as const).map(async (weight) => ({
      name: 'Inter',
      weight,
      data: await readFile(join(process.cwd(), `assets/fonts/inter-${weight}.woff`)),
    }))
  );
let fonts: ReturnType<typeof loadFonts> | undefined;

/** The font files hold no subscripts and no narrow spaces */
const plain = (text: string) => text.replace(/₂/g, '2').replace(/\u202f/g, '\u00a0');

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const svgUrl = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

/** Chinese and Japanese characters take the room of two letters */
const WIDE = /[\u3000-\u9fff\uff00-\uff60]/g;

/** Longer names in smaller letters */
const fit = (text: string, sizes: Array<[maxLength: number, size: number]>, smallest: number) =>
  sizes.find(([max]) => text.length + (text.match(WIDE)?.length ?? 0) <= max)?.[1] ?? smallest;

// ─── Drawings ─────────────────────────────────────────────────────────────────

function mapColor(score: number): string {
  if (score < 0) return BAND_COLORS.nodata;
  const i = MAP_COLOR_STOPS.findIndex(([stop]) => stop >= score);
  const to = MAP_COLOR_STOPS[i]!;
  const from = MAP_COLOR_STOPS[Math.max(0, i - 1)]!;
  const ratio = to[0] === from[0] ? 0 : (score - from[0]) / (to[0] - from[0]);
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `rgb(${[1, 3, 5].map((at) => Math.round(channel(from[1], at) * (1 - ratio) + channel(to[1], at) * ratio)).join(',')})`;
}

function worldMap({ scores }: ShareView): string {
  const paths = (shareMap.shapes as Array<[string, string]>).map(([id, d]) => `<path d="${d}" fill="${mapColor(scores[id] ?? -1)}"/>`).join('');
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${shareMap.width} ${shareMap.height}"><g stroke="${COLORS.void}" stroke-width=".5" stroke-linejoin="round" fill-rule="evenodd">${paths}</g></svg>`
  );
}

/** Same dial as components/ui/ScoreDial.tsx */
function dial(score: number, average: number): string {
  const at = (value: number, radius: number, offset = 0) => {
    const angle = Math.PI - (value * 1.8 + offset) * (Math.PI / 180);
    return `${(100 + radius * Math.cos(angle)).toFixed(2)} ${(96 - radius * Math.sin(angle)).toFixed(2)}`;
  };
  const arcs = BANDS.map(({ band, min, max }) =>
    `<path d="M${at(min, 78, min === 0 ? 0 : 1.1)}A78 78 0 0 1 ${at(max, 78, max === 100 ? 0 : -1.1)}" stroke="${BAND_COLORS[band]}" stroke-width="11" fill="none"/>`
  ).join('');
  const needle = `M${at(score, 67.5)}L${at(score, 86.5)}`;
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 104">${arcs}` +
    `<path d="M0 0L-4 -7H4Z" fill="${COLORS.secondary}" transform="translate(${at(average, 86.5)}) rotate(${average * 1.8 - 90})"/>` +
    `<path d="${needle}" stroke="${COLORS.void}" stroke-width="8" stroke-linecap="round"/>` +
    `<path d="${needle}" stroke="${COLORS.primary}" stroke-width="3.5" stroke-linecap="round"/></svg>`
  );
}

const LOGO = svgUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" fill="none">` +
  `<path d="M4.5 18.5A10.5 10.5 0 0 1 8.4 6.1" stroke="${BAND_COLORS.critical}" stroke-width="3.2"/>` +
  `<path d="M9.6 5.3A10.5 10.5 0 0 1 18.4 5.3" stroke="${BAND_COLORS.fair}" stroke-width="3.2"/>` +
  `<path d="M19.6 6.1A10.5 10.5 0 0 1 23.5 18.5" stroke="${BAND_COLORS.excellent}" stroke-width="3.2"/>` +
  `<path d="M14 14.5L19 9.5" stroke="${COLORS.primary}" stroke-width="2.2" stroke-linecap="round"/>` +
  `<circle cx="14" cy="14.5" r="2.4" fill="${COLORS.primary}"/></svg>`
);

/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- drawn into an image, not a page */

function Flag({ code, width }: { code: string; width: number }) {
  const svg = (flags as Record<string, string>)[code];
  if (svg === undefined) return null;
  const height = Math.round((width * 2) / 3);
  return <img src={svgUrl(svg)} width={width} height={height} style={{ borderRadius: width / 14 }} />;
}

interface TextProps {
  children: string;
  size: number;
  weight?: 400 | 600 | 700;
  color?: string;
  lineHeight?: number;
  /** Room for the text, which then goes on several lines */
  width?: number;
  tracking?: string;
  isOneLine?: boolean;
  locale: Locale;
}

/** The image library cannot join letters nor write from right to left: those scripts come drawn */
function Text({ children, size, weight = 400, color = COLORS.primary, lineHeight = 1.25, width, tracking, isOneLine, locale }: TextProps) {
  if (needsDrawing(locale)) {
    const lines = drawText(plain(children), { locale, size, bold: weight > 400, color, ...(width ? { width } : {}) });
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: localeInfo(locale).dir === 'rtl' ? 'flex-end' : 'flex-start' }}>
        {lines.map((line, i) => <img key={i} src={line.src} width={line.width} height={line.height} />)}
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', fontSize: size, fontWeight: weight, color, lineHeight, ...(width ? { maxWidth: width } : {}), ...(tracking ? { letterSpacing: tracking } : {}), ...(isOneLine ? { whiteSpace: 'nowrap' } : {}) }}>
      {plain(children)}
    </div>
  );
}

function Ordinal({ rank, size, view }: { rank: number; size: number; view: ShareView }) {
  const suffix = ordinalSuffix(rank, view.locale);
  // The letter of 1.º is drawn small and raised already
  const suffixSize = suffix.includes('º') ? size : size * 0.45;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', fontSize: size, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.03em' }}>
      {rank}
      {hasRaisedOrdinals(view.locale) && (
        <span style={{ fontSize: suffixSize, marginLeft: size * 0.04, letterSpacing: 0 }}>{suffix}</span>
      )}
    </div>
  );
}

/** The hand-drawn circle of the panel, around a figure of this size. `scale`: how much larger the figure is than in the panel. */
function Circled({ id, width, height, scale, children }: { id: string; width: number; height: number; scale: number; children: ReactNode }) {
  // More room than in the panel: the circle never crosses a figure, a long one meets the corners of a flat circle
  const side = 5 + (width / scale) * 0.03;
  const above = Math.min(5, width / height);
  const pad = 26 * scale + side * scale;
  const [w, h] = [Math.ceil(width + pad * 2), Math.ceil(height + pad * 2)];
  const path = circlePath(id, width / scale + side * 2, height / scale + above * 2, true);
  return (
    <div style={{ display: 'flex', position: 'relative', alignItems: 'center', width, height }}>
      {children}
      <img
        src={svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path transform="translate(${pad - side * scale} ${pad - above * scale}) scale(${scale})" d="${path}" fill="none" stroke="${COLORS.pen}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}
        width={w}
        height={h}
        style={{ position: 'absolute', left: -pad, top: -pad }}
      />
    </div>
  );
}

const rankWidth = (rank: number, size: number, locale: Locale) =>
  textWidth(String(rank), { locale: 'en', size }) + (hasRaisedOrdinals(locale) ? textWidth(ordinalSuffix(rank, locale), { locale: 'en', size: size * 0.45 }) + size * 0.04 : 0);

// ─── Views ────────────────────────────────────────────────────────────────────

/** Direction of a row, and side where a column starts, in the reading order of the language */
const layout = (locale: Locale) => {
  const isRtl = localeInfo(locale).dir === 'rtl';
  return {
    row: { display: 'flex', flexDirection: isRtl ? 'row-reverse' : 'row' },
    column: { display: 'flex', flexDirection: 'column', alignItems: isRtl ? 'flex-end' : 'flex-start' },
    /** Space after an item of a row */
    after: (space: number) => (isRtl ? { marginLeft: space } : { marginRight: space }),
  } as const;
};

/** Figures of other maps circled in the panel, one per line */
function CircledRows({ figures, isPacked, view }: { figures: CircledFigure[]; isPacked: boolean; view: ShareView }) {
  const { locale } = view;
  const { row, after } = layout(locale);
  const isRoomy = figures.length <= 2;
  const size = isRoomy ? 54 : 42;
  const height = isRoomy ? 124 : figures.length === 3 && !isPacked ? 92 : 76;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 620, marginTop: 22 }}>
      {figures.map(({ id, label, figure }) => {
        const isRank = typeof figure !== 'string';
        const total = isRank ? `/${figure.total}` : '';
        // A long unit makes the figure smaller, not the line longer
        const natural = isRank ? 0 : textWidth(plain(figure), { locale, size });
        const textSize = isRank ? size : Math.min(size, Math.floor((size * 290) / natural));
        const width = isRank
          ? rankWidth(figure.rank, size, locale) + textWidth(total, { locale: 'en', size: size * 0.55 }) + 6
          : Math.min(natural, 290);
        return (
          <div key={id} style={{ ...row, alignItems: 'center', justifyContent: 'space-between', width: 620, height }}>
            <Text locale={locale} size={fit(label, [[24, isRoomy ? 32 : 28]], isRoomy ? 28 : 24)} weight={600} color={COLORS.secondary} lineHeight={1.15} width={250}>{label}</Text>
            <div style={{ ...row, alignItems: 'center', ...after(28) }}>
              {isRank && isTied(figure) && <div style={{ display: 'flex', ...after(44) }}><Text locale={locale} size={24} color={COLORS.muted}>{ui('tied', locale)}</Text></div>}
              <Circled id={id} width={width} height={size * 1.05} scale={isRoomy ? 2 : 1.5}>
                {isRank ? (
                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <Ordinal rank={figure.rank} size={size} view={view} />
                    <span style={{ fontSize: size * 0.55, color: COLORS.muted, lineHeight: 1.25, marginLeft: 6 }}>{total}</span>
                  </div>
                ) : <Text locale={locale} size={textSize} weight={700} isOneLine>{figure}</Text>}
              </Circled>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CountryCard({ view, country }: { view: ShareView; country: NonNullable<ShareView['country']> }) {
  const { locale } = view;
  const { row, column, after } = layout(locale);
  const text = { locale };
  const isCircled = (figure: 'rank' | 'value' | 'score') => country.circled.includes(figure);
  // What was circled leads
  const hasRows = country.others.length > 0;
  const isValueFirst = isCircled('value') && country.value !== null && !hasRows;
  const rankSize = hasRows ? 54 : isValueFirst ? 76 : isCircled('rank') ? 112 : 132;
  /** Room for the circle on the side where the lines start */
  const inset = localeInfo(locale).dir === 'rtl' ? { marginRight: 24 } : { marginLeft: 24 };
  const value = country.value === null ? null : plain(country.value);
  const valueSize = value === null || !isValueFirst ? 32 : Math.min(72, Math.floor((72 * 500) / textWidth(value, { locale, size: 72 })));
  const ordinal = country.rank !== null && <Ordinal rank={country.rank} size={rankSize} view={view} />;
  const score = <span style={{ fontSize: 104, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.03em' }}>{country.score}</span>;
  const gauge = country.score !== null && <img src={dial(country.score, view.average)} width={430} height={224} />;
  return (
    <div style={{ ...row, flex: 1, alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ ...column, width: 620 }}>
        <div style={{ ...row, alignItems: 'center' }}>
          <div style={{ display: 'flex', ...after(24) }}><Flag code={country.code} width={96} /></div>
          <Text {...text} size={fit(country.name, [[14, 62], [20, 48]], 40)} weight={700} lineHeight={1.1} tracking="-0.02em" width={490}>{country.name}</Text>
        </div>
        <div style={{ display: 'flex', marginTop: 28 }}>
          <Text {...text} size={fit(view.label, [[32, 36]], 31)} weight={600} color={COLORS.secondary} width={620}>{view.label}</Text>
        </div>
        {hasRows && <CircledRows figures={isCircled('rank') ? country.others.slice(-2) : country.others} isPacked={isCircled('rank')} view={view} />}
        {isValueFirst && value !== null && (
          <div style={{ display: 'flex', marginTop: 44, marginBottom: 14, ...inset }}>
            <Circled id="value" width={textWidth(value, { locale, size: valueSize })} height={valueSize * 1.25} scale={2.2}>
              <Text {...text} size={valueSize} weight={700} isOneLine>{value}</Text>
            </Circled>
          </div>
        )}
        {hasRows && !isCircled('rank') ? null : country.rank === null ? (
          <div style={{ display: 'flex', marginTop: 28 }}>
            <Text {...text} size={48} weight={600} color={COLORS.muted}>{capitalize(missingLabel(view))}</Text>
          </div>
        ) : (
          <div style={{ ...row, alignItems: 'flex-end', ...(isCircled('rank') && !hasRows ? { marginTop: 44, marginBottom: 16, ...inset } : { marginTop: 26 }) }}>
            <div style={{ display: 'flex', ...after(isCircled('rank') ? 54 : 22) }}>
              {isCircled('rank')
                ? <Circled id="rank" width={rankWidth(country.rank, rankSize, locale)} height={rankSize} scale={rankSize / 44}>{ordinal}</Circled>
                : ordinal}
            </div>
            <div style={{ ...column, marginBottom: rankSize / 10 }}>
              {country.isTied && <Text {...text} size={28} color={COLORS.muted}>{ui('tied', locale)}</Text>}
              <Text {...text} size={36} color={COLORS.secondary}>{ui('outOf', locale, { total: view.total })}</Text>
            </div>
          </div>
        )}
        {country.value !== null && !isValueFirst && !hasRows && (
          <div style={{ display: 'flex', marginTop: 20 }}>
            <Text {...text} size={32} weight={600} width={620}>{country.value + (country.provisional ? ` (${ui('provisional', locale)})` : '')}</Text>
          </div>
        )}
      </div>

      {country.score !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 430 }}>
          <div style={{ display: 'flex', position: 'relative', width: 430, height: 224 }}>
            {gauge}
            <div style={{ display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 16, justifyContent: 'center', alignItems: 'flex-end' }}>
              {isCircled('score')
                ? <Circled id="score" width={textWidth(String(country.score), { locale: 'en', size: 104 })} height={104} scale={2}>{score}</Circled>
                : score}
              <span style={{ fontSize: 32, color: COLORS.muted, marginLeft: isCircled('score') ? 26 : 8, marginBottom: 12 }}>/100</span>
            </div>
          </div>
          <div style={{ ...row, alignItems: 'center', marginTop: 14 }}>
            <div style={{ display: 'flex', width: 22, height: 22, borderRadius: 6, background: getScoreColor(country.score), ...after(14) }} />
            <Text {...text} size={36} weight={600}>{t(WEATHER_CONFIG[getWeatherBand(country.score)].label, locale)}</Text>
          </div>
          <div style={{ display: 'flex', marginTop: 10 }}>
            <Text {...text} size={26} color={COLORS.muted}>{`${ui('worldAvg', locale)} ${view.average}`}</Text>
          </div>
        </div>
      )}
    </div>
  );
}

function RankingCard({ view }: { view: ShareView }) {
  const { locale } = view;
  const { row, column, after } = layout(locale);
  const text = { locale };
  return (
    <div style={{ ...row, flex: 1, alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ ...column, width: 390 }}>
        <Text {...text} size={fit(view.label, [[14, 56], [28, 44]], 36)} weight={700} lineHeight={1.12} tracking="-0.02em" width={390}>{view.label}</Text>
        <div style={{ display: 'flex', marginTop: 16 }}>
          <Text {...text} size={28} color={COLORS.secondary} width={390}>{ui('nCountriesRanked', locale, { n: view.total })}</Text>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28 }}>
          {view.top.map((c) => (
            <div key={c.code} style={{ ...row, alignItems: 'center', height: 50, width: 390, fontSize: 28 }}>
              <span style={{ width: 24, color: COLORS.muted, ...after(10) }}>{c.rank}</span>
              <div style={{ display: 'flex', ...after(10) }}><Flag code={c.code} width={42} /></div>
              <div style={{ ...row, flex: 1 }}>
                <Text {...text} size={fit(c.name, [[15, 28]], 22)} weight={600} width={225}>{c.name}</Text>
              </div>
              <Text {...text} size={28} weight={600}>{c.value === null ? String(c.score) : c.value.length <= 9 ? c.value : c.value.split(' ')[0]!}</Text>
            </div>
          ))}
        </div>
        <div style={{ ...row, justifyContent: 'space-between', width: 390, marginTop: 16, paddingTop: 16, borderTop: `2px solid ${COLORS.border}` }}>
          <Text {...text} size={26} color={COLORS.secondary}>{ui('worldAvg', locale)}</Text>
          <span style={{ fontSize: 26, color: COLORS.secondary }}>{`${view.average}/100`}</span>
        </div>
      </div>
      <img src={worldMap(view)} width={680} height={Math.round((680 * shareMap.height) / shareMap.width)} />
    </div>
  );
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const locale = readLocale(params.get('lang')) ?? 'fr';
  await loadCatalog(locale);
  const view = await readShareView(Object.fromEntries(params));
  const { row, after } = layout(locale);
  fonts ??= loadFonts();
  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: COLORS.void, color: COLORS.primary, fontFamily: 'Inter' }}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '40px 56px 32px' }}>
          <div style={{ ...row, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ ...row, alignItems: 'center' }}>
              <div style={{ display: 'flex', ...after(12) }}><img src={LOGO} width={52} height={52} /></div>
              <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', ...after(18) }}>Barometr</span>
              <Text locale={locale} size={26} color={COLORS.muted}>{ui('observatory', locale)}</Text>
            </div>
            {view.basis !== null && <Text locale={locale} size={26} color={COLORS.muted}>{view.basis}</Text>}
          </div>
          {view.country ? <CountryCard view={view} country={view.country} /> : <RankingCard view={view} />}
        </div>
        <div style={{ display: 'flex', height: 12, backgroundImage: MAP_GRADIENT_CSS }} />
      </div>
    ),
    {
      ...SIZE,
      fonts: await fonts,
      // A new deployment empties Vercel's cache: updated figures show at once
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    }
  );
}
