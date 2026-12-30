'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigation } from '@/lib/context/NavigationContext';
import { AppHeader, MENU_ID } from '@/components/layout/AppHeader';
import { DomainSidebar } from '@/components/navigation/DomainSidebar';
import { CountryPanel } from '@/components/panels/CountryPanel';
import { PanelHeader } from '@/components/panels/PanelHeader';
import { GlobalStatsPanel } from '@/components/panels/GlobalStatsPanel';
import { MapLibreMap } from '@/components/map/MapLibreMap';
import { MapLegend } from '@/components/map/MapLegend';
import { MapTimeline } from '@/components/map/MapTimeline';
import {
  computeScoreMap,
  computeRawValueMap,
  computeGlobalStats,
  computeDomainStats,
  computeIndicatorStats,
  getRankedCountries,
} from '@/lib/aggregate';
import { OutlookYearFilter } from '@/components/ui/OutlookYearFilter';
import { getDomain } from '@/lib/domains/registry';
import { getOutlookRow, getOutlookYear, outlookDomainId, outlookIndicatorId } from '@/lib/outlook';
import { useTimeline } from '@/lib/useTimeline';
import type { OutlookYear } from '@/lib/outlook';
import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { t, ui } from '@/lib/utils/i18n';

// ─── Inner app (uses NavigationContext) ───────────────────────────────────────

function MapAppInner() {
  const { nav, setDomain, setIndicator, setCountry, locale } = useNavigation();
  const [isMobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isMobileStatsOpen, setMobileStatsOpen] = useState(false);

  // Track which right panel is active: 'stats' or 'country'
  type RightPanel = 'stats' | 'country' | null;
  const [rightPanel, setRightPanel] = useState<RightPanel>(
    nav.countryCode ? 'country' : 'stats'
  );

  // Switch to country panel when a country is selected
  const prevCountryRef = useRef(nav.countryCode);
  useEffect(() => {
    if (nav.countryCode !== null && nav.countryCode !== prevCountryRef.current) {
      setRightPanel('country');
    }
    if (nav.countryCode === null && prevCountryRef.current !== null) {
      setRightPanel('stats');
    }
    prevCountryRef.current = nav.countryCode;
  }, [nav.countryCode, nav.domainId]);

  // Switch to stats panel when an indicator is selected
  const prevIndicatorRef = useRef(nav.indicatorId);
  useEffect(() => {
    if (nav.indicatorId !== null && nav.indicatorId !== prevIndicatorRef.current) {
      setRightPanel('stats');
    }
    prevIndicatorRef.current = nav.indicatorId;
  }, [nav.indicatorId]);

  // Show stats panel when a domain is selected
  const prevDomainRef = useRef(nav.domainId);
  useEffect(() => {
    if (nav.domainId !== null && nav.domainId !== prevDomainRef.current) {
      setRightPanel('stats');
    }
    if (nav.domainId === null && prevDomainRef.current !== null && rightPanel !== 'country') {
      setRightPanel('stats');
    }
    prevDomainRef.current = nav.domainId;
  }, [nav.domainId, rightPanel]);

  // Computed maps
  // Kept between renders: a new object would start the colour fade again
  const scoreMap = useMemo(() => computeScoreMap(nav.domainId, nav.indicatorId), [nav.domainId, nav.indicatorId]);

  const rawValueMap = nav.indicatorId !== null
    ? computeRawValueMap(nav.indicatorId)
    : undefined;

  const activeDomain = nav.domainId ? getDomain(nav.domainId)?.definition : undefined;
  const activeIndicator = activeDomain?.indicators.find((i) => i.id === nav.indicatorId);
  const viewTitle = activeIndicator
    ? t(activeIndicator.label, locale)
    : activeDomain
    ? t(activeDomain.label, locale)
    : null;

  // Stats for the sidebar panel
  const stats = (() => {
    if (nav.indicatorId !== null) {
      return computeIndicatorStats(nav.indicatorId);
    }
    if (nav.domainId !== null) {
      return computeDomainStats(nav.domainId);
    }
    return computeGlobalStats();
  })();

  const statsMode = nav.indicatorId !== null
    ? 'indicator' as const
    : nav.domainId !== null
    ? 'domain' as const
    : 'global' as const;

  const rankedCountries = getRankedCountries(nav.domainId, nav.indicatorId);
  const rankMap = Object.fromEntries(rankedCountries.map((c) => [c.geoCode, c.rank]));

  // Estimates and forecasts: same view, another year
  const outlookYear = getOutlookYear(nav.domainId);
  const changeOutlookYear = (year: OutlookYear) => {
    const row = getOutlookRow(nav.indicatorId);
    setDomain(outlookDomainId(year));
    if (row) setIndicator(outlookIndicatorId(year, row));
  };
  const yearFilter = outlookYear !== null && (
    <OutlookYearFilter year={outlookYear} onChange={changeOutlookYear} locale={locale} />
  );

  // Past years: played when a map opens, once nothing covers it
  const isMapCovered = isMobileSidebarOpen || isMobileStatsOpen;
  const { status: historyStatus, timeline } = useTimeline(nav.domainId, nav.indicatorId, isMapCovered);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const pastFrame = timeline && !timeline.isLatest ? timeline.frame : null;
  const historyNote = outlookYear !== null ? undefined
    : historyStatus === 'none' ? ui('noHistory', locale)
    : historyStatus === 'error' ? ui('historyError', locale)
    : undefined;

  const handleCountryClick = useCallback((code: string, name: string) => {
    setCountry(code, name);
  }, [setCountry]);

  const handleCountrySelect = useCallback((code: string, name: string) => {
    setCountry(code, name);
    setMobileSidebarOpen(false);
  }, [setCountry]);

  const handleClose = useCallback(() => {
    setCountry(null, null);
  }, [setCountry]);

  // Safari ignores touch-action for some pinches: refuse the page zoom there too
  useEffect(() => {
    const refuse = (e: Event) => e.preventDefault();
    const events = ['gesturestart', 'gesturechange'];
    events.forEach((name) => document.addEventListener(name, refuse, { passive: false }));
    return () => events.forEach((name) => document.removeEventListener(name, refuse));
  }, []);

  // The menu sits after the map in the page: take the focus there, and back to the logo
  const wasMenuOpen = useRef(false);
  useEffect(() => {
    if (isMobileSidebarOpen) menuRef.current?.focus();
    else if (wasMenuOpen.current) menuButtonRef.current?.focus();
    wasMenuOpen.current = isMobileSidebarOpen;
  }, [isMobileSidebarOpen]);

  // Close panels on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isMobileSidebarOpen) {
          setMobileSidebarOpen(false);
        } else if (rightPanel === 'country') {
          handleClose();
          setRightPanel(nav.domainId ? 'stats' : null);
        } else if (rightPanel === 'stats') {
          setRightPanel(null);
        } else if (nav.domainId !== null) {
          setDomain(null);
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isMobileSidebarOpen, rightPanel, nav.domainId, handleClose, setDomain]);

  const mapButton = 'bg-surface border border-border-default rounded-lg w-[44px] h-[44px] flex items-center justify-center shadow-md text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors';

  // Same content for the desktop panel and the mobile overlay
  const renderStats = (onClose: () => void, afterSelect?: () => void) => stats && (
    <>
      <PanelHeader
        title={viewTitle ?? ui('worldStats', locale)}
        context={activeIndicator && activeDomain ? t(activeDomain.label, locale) : undefined}
        onClose={onClose}
        locale={locale}
      />
      <div className="flex-1 overflow-y-auto">
        {yearFilter && <div className="px-4 pt-3">{yearFilter}</div>}
        {timeline && <p className="px-4 pt-3 text-xs text-text-muted">{ui('latestFigures', locale)}</p>}
        <GlobalStatsPanel
          stats={stats}
          mode={statsMode}
          locale={locale}
          rankedCountries={rankedCountries}
          activeCountryCode={nav.countryCode}
          onCountrySelect={(code, name) => { handleCountrySelect(code, name); afterSelect?.(); }}
          activeDomainId={nav.domainId}
          activeIndicatorId={nav.indicatorId}
          {...(activeIndicator ? { rawUnit: t(activeIndicator.unitLabel, locale) } : {})}
        />
      </div>
    </>
  );

  return (
    <div className="app-shell h-app flex flex-col overflow-hidden bg-void">
      <AppHeader
        ref={menuButtonRef}
        view={viewTitle ?? ui('globalScore', locale)}
        isMenuOpen={isMobileSidebarOpen}
        onMenuToggle={() => setMobileSidebarOpen((v) => !v)}
      />

      <div className="flex flex-1 overflow-hidden relative">
        {/* Left sidebar — hidden on mobile */}
        <div className="hidden md:flex w-[264px] flex-shrink-0 z-10">
          <DomainSidebar
            activeDomainId={nav.domainId}
            activeIndicatorId={nav.indicatorId}
            onDomainSelect={setDomain}
            onIndicatorSelect={setIndicator}
            onCountrySelect={handleCountrySelect}
            locale={locale}
          />
        </div>

        {/* Map container */}
        <div className="flex-1 relative overflow-hidden">
          <MapLibreMap
            scoreMap={pastFrame?.scores ?? scoreMap}
            fadeMs={reducedMotion ? 0 : timeline?.fadeMs ?? 300}
            rankMap={pastFrame ? {} : rankMap}
            yearOf={pastFrame ? (code) => pastFrame.valueYears[code] ?? pastFrame.year : undefined}
            onCountryClick={handleCountryClick}
            selectedCode={nav.countryCode}
            locale={locale}
            {...(rawValueMap !== undefined ? { rawValueMap: pastFrame?.rawValues ?? rawValueMap } : {})}
            {...(activeIndicator ? { indicator: activeIndicator } : {})}
          />

          {(timeline || yearFilter) && (
            <div className="map-overlay map-overlay-top">
              {timeline && <MapTimeline timeline={timeline} indicatorId={nav.indicatorId} reducedMotion={reducedMotion} locale={locale} />}
              {/* The stats panel has its own */}
              {yearFilter && <div className={cn('pointer-events-auto w-[264px]', rightPanel === 'stats' && 'lg:hidden')}>{yearFilter}</div>}
            </div>
          )}

          <div className="map-overlay map-overlay-bottom">
            <MapLegend
              note={historyNote}
              title={viewTitle ?? ui('globalScore', locale)}
              locale={locale}
              {...(activeIndicator ? { indicator: activeIndicator } : {})}
            />
          </div>

          {/* Reopens the right panel once closed (desktop) */}
          {rightPanel === null && (
            <button
              className={cn(mapButton, 'hidden lg:flex absolute top-4 right-4 z-10')}
              onClick={() => setRightPanel('stats')}
              aria-label={ui('fullRanking', locale)}
              title={ui('fullRanking', locale)}
            >
              <Trophy size={20} aria-hidden="true" />
            </button>
          )}

          <button
            className={cn(mapButton, 'lg:hidden absolute bottom-[calc(1rem+var(--bottom-clear))] right-4 z-10')}
            onClick={() => setMobileStatsOpen(true)}
            aria-label={ui('fullRanking', locale)}
          >
            <Trophy size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Right panel — single slot, same width */}
        {rightPanel !== null && (
          <div className="hidden lg:flex flex-col w-[344px] flex-shrink-0 bg-surface border-l border-border-subtle z-10">
            {rightPanel === 'stats' && renderStats(() => setRightPanel(null))}

            {rightPanel === 'country' && nav.countryCode !== null && nav.countryName !== null && (
              <CountryPanel
                key={nav.countryCode}
                countryCode={nav.countryCode}
                countryName={nav.countryName}
                activeDomainId={nav.domainId}
                activeIndicatorId={nav.indicatorId}
                onClose={() => {
                  handleClose();
                  setRightPanel(nav.domainId ? 'stats' : null);
                }}
                onIndicatorSelect={(domainId, indicatorId) => {
                  setDomain(domainId);
                  setIndicator(indicatorId);
                }}
                onDomainSelect={(domainId) => {
                  setDomain(domainId);
                  setRightPanel('stats');
                }}
                locale={locale}
              />
            )}
          </div>
        )}

        {/* Mobile country panel — full-screen overlay */}
        {nav.countryCode !== null && nav.countryName !== null && (
          <div className="lg:hidden fixed inset-0 z-40 bg-surface flex flex-col [&_.overflow-y-auto]:pb-[var(--bottom-clear)] animate-slide-in-right">
            <CountryPanel
              countryCode={nav.countryCode}
              countryName={nav.countryName}
              activeDomainId={nav.domainId}
              activeIndicatorId={nav.indicatorId}
              onClose={() => {
                handleClose();
              }}
              onIndicatorSelect={(domainId, indicatorId) => {
                setDomain(domainId);
                setIndicator(indicatorId);
                handleClose();
              }}
              onDomainSelect={(domainId) => {
                setDomain(domainId);
                handleClose();
              }}
              locale={locale}
            />
          </div>
        )}

        {/* Mobile stats panel — full-screen overlay */}
        {isMobileStatsOpen && (
          <div className="lg:hidden fixed inset-0 z-40 bg-surface flex flex-col [&_.overflow-y-auto]:pb-[var(--bottom-clear)] animate-slide-in-right">
            {renderStats(() => setMobileStatsOpen(false), () => setMobileStatsOpen(false))}
          </div>
        )}

        {/* Mobile menu — under the header, so that the logo that opened it can close it */}
        {isMobileSidebarOpen && (
          <>
          <div className="md:hidden absolute inset-0 z-30 bg-black/50" onClick={() => setMobileSidebarOpen(false)} aria-hidden="true" />
          <nav id={MENU_ID} ref={menuRef} tabIndex={-1} aria-label={ui('domains', locale)} className="md:hidden outline-none absolute inset-y-0 left-0 z-40 w-[300px] max-w-[85vw] pb-[var(--bottom-clear)] bg-surface border-r border-border-default animate-slide-in-left flex flex-col">
            <DomainSidebar
              activeDomainId={nav.domainId}
              activeIndicatorId={nav.indicatorId}
              onDomainSelect={(id) => { setDomain(id); }}
              onIndicatorSelect={(id) => { setIndicator(id); if (id !== null) setMobileSidebarOpen(false); }}
              onCountrySelect={(code, name) => { handleCountrySelect(code, name); setMobileSidebarOpen(false); }}
              locale={locale}
            />
          </nav>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Public export ────────────────────────────────────────────────────────────

export default function MapApp() {
  return <MapAppInner />;
}
