'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { reopenApp, writeAddress } from '@/lib/address';
import { comparedIn, withCountry } from '@/lib/compare';
import { openingView } from '@/lib/mapView';
import { addressReplay, holdAddress, isAddressHeld } from '@/lib/replay/address';
import { loadCatalog } from '@/lib/i18n/catalog';
import { localeInfo, readLocale } from '@/lib/i18n/locales';
import { keepLocale, keptLocale } from '@/lib/installed';
import { ensureMix } from '@/lib/mix';
import { isSameNav, navSearch, readNav, recallMap } from '@/lib/mapMemory';
import { ui } from '@/lib/utils/i18n';
import type { NavState, Locale } from '@/lib/domains/types';

export interface NavigationContextValue {
  nav: NavState;
  setDomain: (domainId: string | null) => void;
  setIndicator: (indicatorId: string | null) => void;
  /** Domain, indicator and year at once */
  setView: (domainId: string | null, indicatorId: string | null, year: number | null) => void;
  /** One of the countries side by side takes over the panel, unless it is wanted alone */
  setCountry: (geoCode: string | null, isAlone?: boolean) => void;
  /** Puts a country beside the one that is open, or takes it away */
  compareCountry: (geoCode: string) => void;
  /** For a replay: no new entry in the history */
  changeNav: (change: (nav: NavState) => NavState) => void;
  /** Written over the current address: no new entry in the history */
  setYear: (year: number | null) => void;
  /** Circles a figure of the open country, or takes its circle away; same address rule as the year */
  setMarks: (marks: string[], showsValues: boolean) => void;
  setShowsValues: (showsValues: boolean) => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** false until the address is read and its language downloaded */
  isReady: boolean;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used inside NavigationProvider');
  return ctx;
}

/** The About page keeps the view of the map to go back to, but not in its own address */
const isAbout = () => /\/about\/?$/.test(window.location.pathname);

interface NavigationProviderProps {
  children: React.ReactNode;
}

export function NavigationProvider({ children }: NavigationProviderProps) {
  const [locale, showLocale] = useState<Locale>('fr');
  const [isReady, setReady] = useState(false);

  // The page keeps its language until the texts of the new one are there
  const wanted = useRef<Locale>('fr');
  const setLocale = useCallback(async (next: Locale) => {
    wanted.current = next;
    try {
      await loadCatalog(next);
      if (wanted.current === next) showLocale(next);
    } catch { /* offline: stay in the current language */ }
  }, []);

  const [nav, setNav] = useState<NavState>({
    domainId: null,
    indicatorId: null,
    countryCode: null,
    year: null,
    marks: [],
    showsValues: false,
  });

  // Before anything reads the view
  ensureMix(nav.domainId);

  // Track whether the next URL update should push a new history entry
  const shouldPushRef = useRef(false);

  // Read the state from the URL: when the page opens, and when Back or Forward changes the address
  useEffect(() => {
    const read = () => {
      const left = isAbout() ? recallMap()?.nav : readNav(window.location.search);
      if (left) setNav(left);
      return setLocale(readLocale(new URLSearchParams(window.location.search).get('lang')) ?? keptLocale() ?? 'fr');
    };
    reopenApp();
    openingView();
    const opened = read();
    // The link holds the view a replay ends on: the page opens on the one it starts from
    const memory = recallMap();
    const isBack = memory !== null && isSameNav(memory.nav, readNav(window.location.search));
    const replay = isAbout() || isBack ? null : addressReplay();
    if (replay) {
      holdAddress(true);
      setNav({ ...replay.stacks[0]!.nav, year: null });
    }
    void opened.then(() => setReady(true));
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [setLocale]);

  useEffect(() => {
    const { tag, dir } = localeInfo(locale);
    document.documentElement.lang = tag.split('-u-')[0]!;
    document.documentElement.dir = dir;
    if (!isReady) return;
    document.title = ui('siteTitle', locale);
    keepLocale(locale);
  }, [locale, isReady]);

  // Sync state → URL
  useEffect(() => {
    if (!isReady || isAddressHeld()) return;
    writeAddress(window.location.pathname + navSearch(isAbout() ? null : nav, locale), { isNew: shouldPushRef.current });
    shouldPushRef.current = false;
  }, [nav, locale, isReady]);

  const changeNav = useCallback((change: (nav: NavState) => NavState) => setNav(change), []);

  const setDomain = useCallback((domainId: string | null) => {
    shouldPushRef.current = true;
    setNav((prev) => ({
      ...prev,
      domainId,
      indicatorId: null, // reset indicator when domain changes
      year: null,
      marks: [],
    }));
  }, []);

  const setIndicator = useCallback((indicatorId: string | null) => {
    setNav((prev) => ({ ...prev, indicatorId, year: null, marks: [] }));
  }, []);

  const setView = useCallback((domainId: string | null, indicatorId: string | null, year: number | null) => {
    shouldPushRef.current = true;
    setNav((prev) => ({ ...prev, domainId, indicatorId, year, marks: [] }));
  }, []);

  const setYear = useCallback((year: number | null) => {
    setNav((prev) => (prev.year === year ? prev : { ...prev, year }));
  }, []);

  const setCountry = useCallback((geoCode: string | null, isAlone = false) => {
    shouldPushRef.current = true;
    setNav((prev) => {
      const compared = comparedIn(prev);
      const isAmong = !isAlone && geoCode !== null && compared.includes(geoCode);
      return { ...prev, countryCode: geoCode, compared: isAmong ? compared : [], marks: prev.countryCode === geoCode ? prev.marks : [] };
    });
  }, []);

  const compareCountry = useCallback((geoCode: string) => {
    shouldPushRef.current = true;
    setNav((prev) => withCountry(prev, geoCode));
  }, []);

  const setMarks = useCallback((marks: string[], showsValues: boolean) => {
    setNav((prev) => ({
      ...prev,
      marks,
      showsValues,
    }));
  }, []);

  const setShowsValues = useCallback((showsValues: boolean) => {
    setNav((prev) => (prev.showsValues === showsValues ? prev : { ...prev, showsValues }));
  }, []);

  return (
    <NavigationContext.Provider value={{ nav, setDomain, setIndicator, setView, setCountry, compareCountry, changeNav, setYear, setMarks, setShowsValues, locale, setLocale, isReady }}>
      {children}
    </NavigationContext.Provider>
  );
}
