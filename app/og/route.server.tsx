/** Image of the link previews, drawn for the view given in the address */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import * as flags from 'country-flag-icons/string/3x2';
import shareMap from '@/lib/data/share-map.json';
import { computeScoreMap } from '@/lib/aggregate';
import { BANDS, BAND_COLORS, MAP_COLOR_STOPS, MAP_GRADIENT_CSS, WEATHER_CONFIG, getScoreColor, getWeatherBand } from '@/lib/scoring';
import { missingLabel, readShareView } from '@/lib/share';
import type { ShareView } from '@/lib/share';
import { ordinalSuffix } from '@/lib/utils/format';
import { ui } from '@/lib/utils/i18n';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIZE = { width: 1200, height: 630 };
// Same palette as tailwind.config.ts
const COLORS = { void: '#0B1219', border: '#2C3C4E', primary: '#EAF0F6', secondary: '#B4C3D2', muted: '#8397AC' };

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

/** Longer names in smaller letters */
const fit = (text: string, sizes: Array<[maxLength: number, size: number]>, smallest: number) =>
  sizes.find(([max]) => text.length <= max)?.[1] ?? smallest;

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

function worldMap({ domainId, indicatorId }: ShareView): string {
  const scores = computeScoreMap(domainId, indicatorId);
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
  return <img src={svgUrl(svg)} width={width} height={height} style={{ borderRadius: width / 14, marginRight: width / 4 }} />;
}

function Ordinal({ rank, size, view }: { rank: number; size: number; view: ShareView }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', fontSize: size, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.03em' }}>
      {rank}
      <span style={{ fontSize: size * 0.45, marginLeft: size * 0.04, letterSpacing: 0 }}>{ordinalSuffix(rank, view.locale)}</span>
    </div>
  );
}

// ─── Views ────────────────────────────────────────────────────────────────────

function CountryCard({ view, country }: { view: ShareView; country: NonNullable<ShareView['country']> }) {
  const { locale } = view;
  const name = plain(country.name);
  const label = plain(view.label);
  return (
    <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 620 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Flag code={country.code} width={96} />
          <div style={{ display: 'flex', flex: 1, fontSize: fit(name, [[14, 62], [20, 48]], 40), fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em' }}>{name}</div>
        </div>
        <div style={{ display: 'flex', marginTop: 28, fontSize: fit(label, [[32, 36]], 31), fontWeight: 600, color: COLORS.secondary, lineHeight: 1.25 }}>{label}</div>
        {country.rank === null ? (
          <div style={{ display: 'flex', marginTop: 28, fontSize: 48, fontWeight: 600, color: COLORS.muted }}>{capitalize(missingLabel(view))}</div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 26 }}>
            <Ordinal rank={country.rank} size={132} view={view} />
            <div style={{ display: 'flex', marginLeft: 22, marginBottom: 14, fontSize: 36, color: COLORS.secondary }}>
              {`${ui('of', locale)} ${view.total} ${ui('countries', locale)}`}
            </div>
          </div>
        )}
        {country.value !== null && (
          <div style={{ display: 'flex', marginTop: 20, fontSize: 32, fontWeight: 600 }}>
            {plain(country.value) + (country.provisional ? ` (${ui('provisional', locale)})` : '')}
          </div>
        )}
      </div>

      {country.score !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 430 }}>
          <div style={{ display: 'flex', position: 'relative', width: 430, height: 224 }}>
            <img src={dial(country.score, view.average)} width={430} height={224} />
            <div style={{ display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 16, justifyContent: 'center', alignItems: 'flex-end' }}>
              <span style={{ fontSize: 104, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.03em' }}>{country.score}</span>
              <span style={{ fontSize: 32, color: COLORS.muted, marginLeft: 8, marginBottom: 12 }}>/100</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', marginTop: 14, fontSize: 36, fontWeight: 600 }}>
            <div style={{ display: 'flex', width: 22, height: 22, borderRadius: 6, marginRight: 14, background: getScoreColor(country.score) }} />
            {WEATHER_CONFIG[getWeatherBand(country.score)].label[locale]}
          </div>
          <div style={{ display: 'flex', marginTop: 10, fontSize: 26, color: COLORS.muted }}>{`${ui('worldAvg', locale)} ${view.average}`}</div>
        </div>
      )}
    </div>
  );
}

function RankingCard({ view }: { view: ShareView }) {
  const { locale } = view;
  const label = plain(view.label);
  return (
    <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: 390 }}>
        <div style={{ display: 'flex', fontSize: fit(label, [[14, 56], [28, 44]], 36), fontWeight: 700, lineHeight: 1.12, letterSpacing: '-0.02em' }}>{label}</div>
        <div style={{ display: 'flex', marginTop: 16, fontSize: 28, color: COLORS.secondary }}>{`${view.total} ${ui('countriesRanked', locale)}`}</div>
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28 }}>
          {view.top.map((c) => (
            <div key={c.code} style={{ display: 'flex', alignItems: 'center', height: 50, fontSize: 28 }}>
              <span style={{ width: 34, color: COLORS.muted }}>{c.rank}</span>
              <Flag code={c.code} width={42} />
              <div style={{ display: 'flex', flex: 1, fontWeight: 600, fontSize: fit(c.name, [[15, 28]], 22) }}>{plain(c.name)}</div>
              <span style={{ fontWeight: 600 }}>{plain(c.value === null ? String(c.score) : c.value.length <= 9 ? c.value : c.value.split(' ')[0]!)}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, paddingTop: 16, borderTop: `2px solid ${COLORS.border}`, fontSize: 26, color: COLORS.secondary }}>
          <span>{ui('worldAvg', locale)}</span>
          <span>{`${view.average}/100`}</span>
        </div>
      </div>
      <img src={worldMap(view)} width={680} height={Math.round((680 * shareMap.height) / shareMap.width)} />
    </div>
  );
}

export async function GET(request: Request) {
  const view = readShareView(Object.fromEntries(new URL(request.url).searchParams));
  fonts ??= loadFonts();
  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: COLORS.void, color: COLORS.primary, fontFamily: 'Inter' }}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '40px 56px 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 26, color: COLORS.muted }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <img src={LOGO} width={52} height={52} />
              <span style={{ marginLeft: 12, fontSize: 34, fontWeight: 700, color: COLORS.primary, letterSpacing: '-0.02em' }}>Barometr</span>
              <span style={{ marginLeft: 18 }}>{ui('observatory', view.locale)}</span>
            </div>
            {view.period !== null && <span>{plain(`${ui('data', view.locale)} ${view.period}`)}</span>}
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
