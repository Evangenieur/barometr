'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadCatalog } from '@/lib/i18n/catalog';
import { localeInfo, readLocale } from '@/lib/i18n/locales';
import { ui } from '@/lib/utils/i18n';
import type { NavState, Locale } from '@/lib/domains/types';

export interface NavigationContextValue {
  nav: NavState;
  setDomain: (domainId: string | null) => void;
  setIndicator: (indicatorId: string | null) => void;
  setCountry: (geoCode: string | null) => void;
  /** Written over the current address: no new entry in the history */
  setYear: (year: number | null) => void;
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
  });

  // Track whether the next URL update should push a new history entry
  const shouldPushRef = useRef(false);

  // Read the state from the URL: when the page opens, and when Back or Forward changes the address
  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      const year = params.get('year') ?? '';
      setNav({
        domainId:    params.get('domain'),
        indicatorId: params.get('indicator'),
        countryCode: params.get('country'),
        year: /^\d{4}$/.test(year) ? Number(year) : null,
      });
      return setLocale(readLocale(params.get('lang')) ?? 'fr');
    };
    void read().then(() => setReady(true));
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [setLocale]);

  useEffect(() => {
    const { tag, dir } = localeInfo(locale);
    document.documentElement.lang = tag.split('-u-')[0]!;
    document.documentElement.dir = dir;
    if (isReady) document.title = ui('siteTitle', locale);
  }, [locale, isReady]);

  // Sync state → URL
  useEffect(() => {
    if (!isReady) return;
    const params = new URLSearchParams();
    if (nav.domainId    !== null) params.set('domain',    nav.domainId);
    if (nav.indicatorId !== null) params.set('indicator', nav.indicatorId);
    if (nav.countryCode !== null) params.set('country',   nav.countryCode);
    if (nav.year        !== null) params.set('year',      String(nav.year));
    if (locale !== 'fr')          params.set('lang',      locale);
    const search = params.toString();
    const newUrl = window.location.pathname + (search ? '?' + search : '') + window.location.hash;
    if (shouldPushRef.current) {
      window.history.pushState(null, '', newUrl);
      shouldPushRef.current = false;
    } else {
      window.history.replaceState(null, '', newUrl);
    }
  }, [nav, locale, isReady]);

  const setDomain = useCallback((domainId: string | null) => {
    shouldPushRef.current = true;
    setNav((prev) => ({
      ...prev,
      domainId,
      indicatorId: null, // reset indicator when domain changes
      year: null,
    }));
  }, []);

  const setIndicator = useCallback((indicatorId: string | null) => {
    setNav((prev) => ({ ...prev, indicatorId, year: null }));
  }, []);

  const setYear = useCallback((year: number | null) => {
    setNav((prev) => (prev.year === year ? prev : { ...prev, year }));
  }, []);

  const setCountry = useCallback((geoCode: string | null) => {
    shouldPushRef.current = true;
    setNav((prev) => ({ ...prev, countryCode: geoCode }));
  }, []);

  return (
    <NavigationContext.Provider value={{ nav, setDomain, setIndicator, setCountry, setYear, locale, setLocale, isReady }}>
      {children}
    </NavigationContext.Provider>
  );
}
