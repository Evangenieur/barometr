'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { ContributionSection, DomainsSection, MethodSection, SourcesSection } from '@/components/about/AboutSections';
import { InfoHow } from '@/components/info/InfoHow';
import { InfoMap } from '@/components/info/InfoMap';
import { InfoMore } from '@/components/info/InfoMore';
import { PanelSizeButton } from '@/components/panels/PanelSize';
import { hasInfoCatalog, loadInfoCatalog } from '@/lib/i18n/catalog';
import { infoText } from '@/lib/info/infoText';
import { useNavigation } from '@/lib/context/NavigationContext';
import { INFO_TABS, navSearch, type InfoMemory, type InfoPage } from '@/lib/mapMemory';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

const TABS = INFO_TABS;

/** The long texts, shared with the About page */
const PAGES: Record<InfoPage, { title: 'method' | 'allDomains' | 'sources' | 'code'; Section: typeof MethodSection }> = {
  method: { title: 'method', Section: MethodSection },
  domains: { title: 'allDomains', Section: DomainsSection },
  sources: { title: 'sources', Section: SourcesSection },
  guide: { title: 'code', Section: ContributionSection },
};

interface InfoPanelProps {
  /** What the map shows */
  view: string;
  domainId: string | null;
  indicatorId: string | null;
  countryCode: string | null;
  onDomainSelect: (domainId: string) => void;
  onIndicatorSelect: (indicatorId: string) => void;
  onClose: () => void;
  /** Read when the panel opens, then kept up to date */
  memory: InfoMemory;
  locale: Locale;
}

/** What the "i" opens: the map in view first, then how Barometr works, then the way to more */
export default function InfoPanel({ view, domainId, indicatorId, countryCode, onDomainSelect, onIndicatorSelect, onClose, memory, locale }: InfoPanelProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(memory.tab);
  const [page, setPage] = useState<InfoPage | null>(memory.page);
  const [, setLoaded] = useState<Locale | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const tx = infoText(locale);

  // Offline, the texts stay in English
  const [failed, setFailed] = useState<Locale | null>(null);
  useEffect(() => {
    let isCurrent = true;
    loadInfoCatalog(locale).then(() => isCurrent && setLoaded(locale), () => isCurrent && setFailed(locale));
    return () => { isCurrent = false; };
  }, [locale]);

  // Each text is read from its start, except the one the visitor comes back to
  const isShown = hasInfoCatalog(locale) || failed === locale;
  const text = page ?? `${tab}/${domainId}/${indicatorId}`;
  const shown = useRef<{ text: string | null; page: InfoPage | null }>({ text: null, page: null });
  useEffect(() => {
    if (!isShown || shown.current.text === text) return;
    const isBack = shown.current.text === null || (shown.current.page !== null && page === null);
    shown.current = { text, page };
    memory.tab = tab;
    memory.page = page;
    content.current?.scrollTo(0, isBack ? memory.scroll[text] ?? 0 : 0);
  }, [isShown, text, tab, page, memory]);

  // The browser's Back, or a swipe, leaves a long text before it leaves the map
  const openPage = (next: InfoPage) => {
    window.history.pushState(null, '', window.location.href);
    setPage(next);
  };
  const { nav } = useNavigation();
  const address = useRef((): string => '');
  useEffect(() => { address.current = () => window.location.pathname + navSearch(nav, locale); }, [nav, locale]);
  const isClosing = useRef(false);
  // In a ref: a listener put back in the middle of the event would miss it
  const closePanel = useRef(onClose);
  useEffect(() => { closePanel.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!page) return;
    const leave = (e: PopStateEvent) => {
      // Only the text goes: the year or the language may have changed since it was opened
      e.stopImmediatePropagation();
      window.history.replaceState(null, '', address.current());
      if (isClosing.current) closePanel.current();
      else setPage(null);
    };
    window.addEventListener('popstate', leave, true);
    return () => window.removeEventListener('popstate', leave, true);
  }, [page]);
  const close = () => {
    if (!page) return onClose();
    isClosing.current = true;
    window.history.back();
  };
  const wasPage = useRef<InfoPage | null>(page);
  useEffect(() => {
    if (page) document.getElementById('info-back')?.focus({ preventScroll: true });
    else if (wasPage.current) document.getElementById(`info-row-${wasPage.current}`)?.focus({ preventScroll: true });
    wasPage.current = page;
  }, [page]);

  const moveTab = (e: KeyboardEvent) => {
    const forward = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + (e.key === forward ? 1 : TABS.length - 1)) % TABS.length]!;
    setTab(next);
    document.getElementById(`info-${next}`)?.focus();
  };

  if (!isShown) return null;
  const Section = page && PAGES[page].Section;

  return (
    <>
      <div className="flex items-start ps-2 pe-3 lg:pt-3 flex-shrink-0">
        {page ? (
          <h2 className="flex-1 min-w-0">
            <button
              id="info-back"
              onClick={() => window.history.back()}
              aria-label={`${tx('tabMore')} · ${tx(PAGES[page].title)}`}
              className="flex items-center gap-1 min-h-[36px] max-w-full ps-0.5 pe-2 pb-1 rounded-md text-start text-md font-semibold leading-tight text-text-primary"
            >
              <ChevronLeft size={20} className="flex-shrink-0 text-accent-blue rtl:rotate-180" aria-hidden="true" />
              {tx(PAGES[page].title)}
            </button>
          </h2>
        ) : (
        <div role="tablist" onKeyDown={moveTab} className="flex-1 min-w-0 flex">
          {TABS.map((id) => (
            <button
              key={id}
              id={`info-${id}`}
              role="tab"
              aria-selected={tab === id}
              aria-controls="info-content"
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              className={cn(
                'min-h-[36px] px-2 pb-2 pt-1 text-sm lg:text-xs leading-tight text-center transition-colors',
                tab === id ? 'text-text-primary font-semibold' : 'text-text-muted hover:text-text-primary'
              )}
            >
              <span className={cn('inline-block pb-1 border-b-2', tab === id ? 'border-accent-blue' : 'border-transparent')}>{tx(id)}</span>
            </button>
          ))}
        </div>
        )}
        <PanelSizeButton locale={locale} className="me-1" />
        <button
          onClick={close}
          className="w-[28px] h-[28px] flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-colors flex-shrink-0"
          aria-label={ui('close', locale)}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div
        ref={content}
        onScroll={(e) => { memory.scroll[text] = e.currentTarget.scrollTop; }}
        id="info-content"
        {...(page ? {} : { role: 'tabpanel', 'aria-labelledby': `info-${tab}` })}
        tabIndex={0}
        className="flex-1 overflow-y-auto px-4 pt-2 pb-5 !outline-none"
      >
        {/* Lines stay readable once the panel fills a wide screen */}
        <div className="max-w-[680px] mx-auto">
          {Section && <Section locale={locale} inPanel />}
          {!page && tab === 'tabMap' && <InfoMap domainId={domainId} indicatorId={indicatorId} onDomainSelect={onDomainSelect} onIndicatorSelect={onIndicatorSelect} locale={locale} />}
          {!page && tab === 'tabHow' && <InfoHow domainId={domainId} indicatorId={indicatorId} countryCode={countryCode} locale={locale} />}
          {!page && tab === 'tabMore' && <InfoMore view={view} onOpen={openPage} locale={locale} />}
        </div>
      </div>
    </>
  );
}
