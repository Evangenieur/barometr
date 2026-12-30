'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { InfoHow } from '@/components/info/InfoHow';
import { InfoMap } from '@/components/info/InfoMap';
import { InfoMore } from '@/components/info/InfoMore';
import { hasInfoCatalog, loadInfoCatalog } from '@/lib/i18n/catalog';
import { infoText } from '@/lib/info/infoText';
import { INFO_TABS, type InfoMemory } from '@/lib/mapMemory';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

const TABS = INFO_TABS;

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
  const text = `${tab}/${domainId}/${indicatorId}`;
  const shownText = useRef<string | null>(null);
  useEffect(() => {
    if (!isShown || shownText.current === text) return;
    const top = shownText.current === null ? memory.scroll : 0;
    shownText.current = text;
    memory.tab = tab;
    content.current?.scrollTo(0, top);
  }, [isShown, text, tab, memory]);

  const moveTab = (e: KeyboardEvent) => {
    const forward = document.documentElement.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + (e.key === forward ? 1 : TABS.length - 1)) % TABS.length]!;
    setTab(next);
    document.getElementById(`info-${next}`)?.focus();
  };

  if (!isShown) return null;

  return (
    <>
      <div className="flex items-start ps-2 pe-3 lg:pt-3 flex-shrink-0">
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
        <button
          onClick={onClose}
          className="w-[28px] h-[28px] flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-colors flex-shrink-0"
          aria-label={ui('close', locale)}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div ref={content} onScroll={(e) => { memory.scroll = e.currentTarget.scrollTop; }} id="info-content" role="tabpanel" aria-labelledby={`info-${tab}`} tabIndex={0} className="flex-1 overflow-y-auto px-4 pt-2 pb-5 !outline-none">
        {tab === 'tabMap' && <InfoMap domainId={domainId} indicatorId={indicatorId} onDomainSelect={onDomainSelect} onIndicatorSelect={onIndicatorSelect} locale={locale} />}
        {tab === 'tabHow' && <InfoHow domainId={domainId} indicatorId={indicatorId} countryCode={countryCode} locale={locale} />}
        {tab === 'tabMore' && <InfoMore view={view} locale={locale} />}
      </div>
    </>
  );
}
