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
  setCountry: (geoCode: string | null, geoName: string | null) => void;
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
    countryName: null,
  });

  // Track whether the next URL update should push a new history entry
  const shouldPushRef = useRef(false);

  // Read initial state from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const domainId    = params.get('domain');
    const indicatorId = params.get('indicator');
    const countryCode = params.get('country');
    const countryName = params.get('name');
    const lang        = readLocale(params.get('lang'));
    setNav({
      domainId:    domainId    ?? null,
      indicatorId: indicatorId ?? null,
      countryCode: countryCode ?? null,
      countryName: countryName ?? null,
    });
    void setLocale(lang ?? 'fr').then(() => setReady(true));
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
    if (nav.countryName !== null) params.set('name',      nav.countryName);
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
    }));
  }, []);

  const setIndicator = useCallback((indicatorId: string | null) => {
    setNav((prev) => ({ ...prev, indicatorId }));
  }, []);

  const setCountry = useCallback((geoCode: string | null, geoName: string | null) => {
    shouldPushRef.current = true;
    setNav((prev) => ({ ...prev, countryCode: geoCode, countryName: geoName }));
  }, []);

  return (
    <NavigationContext.Provider value={{ nav, setDomain, setIndicator, setCountry, locale, setLocale, isReady }}>
      {children}
    </NavigationContext.Provider>
  );
}
