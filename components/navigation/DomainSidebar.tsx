'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Globe, LineChart } from 'lucide-react';
import { SearchInput, type SearchableView } from '@/components/navigation/SearchInput';
import { DomainIcon } from '@/components/ui/DomainIcon';
import { getAllDomains, getDomain, getDomainsByGroup, getGroupLabel, DOMAIN_GROUPS } from '@/lib/domains/registry';
import { AGGREGATE_DATA } from '@/lib/aggregate';
import { DEFAULT_OUTLOOK_YEAR, OUTLOOK_ROWS, getOutlookYear, outlookDomainId, outlookIndicatorId } from '@/lib/outlook';
import { t, ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';
import { countryName } from '@/lib/utils/countries';
import { cn } from '@/lib/utils/cn';

/** Brings the selected row to the middle of the menu, unless it is already in sight. Offsets, not rectangles: the interface may lie on its side. */
function revealSelected(box: HTMLElement | null) {
  const row = box?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? box?.querySelector<HTMLElement>('[data-selected]');
  if (!box || !row) return;
  const isInSight = row.offsetTop >= box.scrollTop && row.offsetTop + row.offsetHeight <= box.scrollTop + box.clientHeight;
  if (!isInSight) box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2;
}

interface DomainSidebarProps {
  activeDomainId: string | null;
  activeIndicatorId: string | null;
  onDomainSelect: (domainId: string | null) => void;
  onIndicatorSelect: (indicatorId: string | null) => void;
  onCountrySelect: (geoCode: string) => void;
  /** From the search: a domain, or one of its indicators, at once */
  onViewSelect: (domainId: string, indicatorId: string | null) => void;
  locale: Locale;
}

export const DomainSidebar = memo(function DomainSidebar({
  activeDomainId,
  activeIndicatorId,
  onDomainSelect,
  onIndicatorSelect,
  onCountrySelect,
  onViewSelect,
  locale,
}: DomainSidebarProps) {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['economy', 'society', 'security', 'environment']));
  const domainsByGroup = getDomainsByGroup();
  const allDomains = getAllDomains();

  const countries = useMemo(
    () => AGGREGATE_DATA
      .map(({ geoCode, geoName }) => ({ geoCode, geoName, name: countryName(geoCode, geoName, locale) }))
      .sort((a, b) => a.name.localeCompare(b.name, locale)),
    [locale]
  );

  const views = useMemo(() => {
    const outlook = getDomain(outlookDomainId(DEFAULT_OUTLOOK_YEAR));
    return [...getAllDomains(), ...(outlook ? [outlook] : [])].flatMap(({ definition: domain }): SearchableView[] => {
      const name = t(domain.label, locale);
      // The estimates go by their name in the menu
      const menuName = domain === outlook?.definition ? ui('outlook', locale) : null;
      return [
        { domain, indicatorId: null, name, context: menuName, nameEn: t(domain.label, 'en') },
        ...domain.indicators.map(({ id, label }) => (
          { domain, indicatorId: id, name: t(label, locale), context: menuName ?? name, nameEn: t(label, 'en') }
        )),
      ];
    });
  }, [locale]);

  const outlookYear = getOutlookYear(activeDomainId);

  const handleViewSelect = (domainId: string, indicatorId: string | null) => {
    // Its row may be in a folded group
    const group = getDomain(domainId)?.definition.group;
    if (group) setExpandedGroups((prev) => new Set(prev).add(group));
    onViewSelect(domainId, indicatorId);
  };

  // A view opened from elsewhere (a link, a country's panel) unfolds its group as well
  const activeGroup = activeDomainId === null ? undefined : getDomain(activeDomainId)?.definition.group;
  const [seenDomainId, setSeenDomainId] = useState(activeDomainId);
  if (seenDomainId !== activeDomainId) {
    setSeenDomainId(activeDomainId);
    if (activeGroup) setExpandedGroups((prev) => new Set(prev).add(activeGroup));
  }

  const list = useRef<HTMLDivElement>(null);
  const isGroupOpen = activeGroup !== undefined && expandedGroups.has(activeGroup);
  useLayoutEffect(() => revealSelected(list.current), [activeDomainId, activeIndicatorId, isGroupOpen]);

  // Hidden on a phone held upright, this menu shows once the phone is turned
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    let wasHidden = box.clientHeight === 0;
    const observer = new ResizeObserver(() => {
      const isHidden = box.clientHeight === 0;
      if (wasHidden && !isHidden) revealSelected(box);
      wasHidden = isHidden;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleDomainClick = (domainId: string) => {
    if (activeDomainId === domainId) {
      onDomainSelect(null);
      onIndicatorSelect(null);
    } else {
      onDomainSelect(domainId);
      onIndicatorSelect(null);
    }
  };

  const rowBase = 'flex items-center gap-2.5 w-full h-[34px] px-4 text-sm text-start transition-colors duration-100';
  const rowIdle = 'text-text-secondary hover:bg-elevated hover:text-text-primary';
  const rowActive = 'bg-elevated text-text-primary font-medium';

  return (
    <aside
      className="w-full flex-1 min-h-0 flex flex-col bg-surface overflow-hidden"
      aria-label={ui('domains', locale)}
    >
      <div className="p-3 border-b border-border-subtle">
        <SearchInput countries={countries} views={views} onSelect={onCountrySelect} onViewSelect={handleViewSelect} />
      </div>

      <div ref={list} className="relative flex-1 overflow-y-auto py-2">
        <button
          onClick={() => { onDomainSelect(null); onIndicatorSelect(null); }}
          className={cn(rowBase, activeDomainId === null ? rowActive : rowIdle)}
          aria-current={activeDomainId === null ? 'page' : undefined}
        >
          <Globe size={16} strokeWidth={1.75} className={activeDomainId === null ? 'text-accent-blue' : 'text-text-muted'} aria-hidden="true" />
          {ui('globalView', locale)}
        </button>

        {/* Same place as the global view: it has its own score, apart from the domains */}
        <button
          onClick={() => onDomainSelect(outlookYear === null ? outlookDomainId(DEFAULT_OUTLOOK_YEAR) : null)}
          className={cn(rowBase, outlookYear !== null ? rowActive : rowIdle)}
          aria-expanded={outlookYear !== null}
          data-selected={outlookYear !== null || undefined}
        >
          <LineChart size={16} strokeWidth={1.75} className={outlookYear !== null ? 'text-accent-blue' : 'text-text-muted'} aria-hidden="true" />
          {ui('outlook', locale)}
        </button>
        {outlookYear !== null && (
          <div className="bg-base py-1">
            {OUTLOOK_ROWS.map((row) => {
              const id = outlookIndicatorId(outlookYear, row);
              const isIndActive = activeIndicatorId === id;
              return (
                <button
                  key={row}
                  onClick={() => onIndicatorSelect(isIndActive ? null : id)}
                  className={cn(
                    'block w-full ps-[42px] pe-4 py-1.5 text-xs text-start transition-colors duration-100',
                    isIndActive ? 'text-accent-blue font-medium' : 'text-text-secondary hover:text-text-primary hover:bg-elevated'
                  )}
                  aria-pressed={isIndActive}
                >
                  {ui(row, locale)}
                </button>
              );
            })}
          </div>
        )}

        {DOMAIN_GROUPS.map((group) => {
          const domainsInGroup = domainsByGroup.get(group.id);
          if (!domainsInGroup || domainsInGroup.length === 0) return null;
          const isExpanded = expandedGroups.has(group.id);

          return (
            <div key={group.id} className="mt-2">
              <button
                onClick={() => toggleGroup(group.id)}
                className="flex items-center justify-between w-full h-[28px] px-4 text-xs text-text-muted hover:text-text-primary transition-colors duration-100"
                aria-expanded={isExpanded}
              >
                {getGroupLabel(group.id, locale)}
                <ChevronDown size={13} className={cn('transition-transform', !isExpanded && '-rotate-90 rtl:rotate-90')} aria-hidden="true" />
              </button>

              {isExpanded && domainsInGroup.map(({ definition }) => {
                const isActive = activeDomainId === definition.id;

                return (
                  <div key={definition.id}>
                    <button
                      onClick={() => handleDomainClick(definition.id)}
                      className={cn(rowBase, isActive ? rowActive : rowIdle)}
                      aria-expanded={isActive}
                      data-selected={isActive || undefined}
                    >
                      <DomainIcon definition={definition} className={cn('flex-shrink-0', isActive ? 'text-accent-blue' : 'text-text-muted')} />
                      <span className="flex-1 min-w-0 truncate">{t(definition.label, locale)}</span>
                    </button>

                    {isActive && (
                      <div className="bg-base py-1">
                        {definition.indicators.map((ind) => {
                          const isIndActive = activeIndicatorId === ind.id;
                          return (
                            <button
                              key={ind.id}
                              onClick={() => onIndicatorSelect(isIndActive ? null : ind.id)}
                              className={cn(
                                'block w-full ps-[42px] pe-4 py-1.5 text-xs text-start transition-colors duration-100',
                                isIndActive
                                  ? 'text-accent-blue font-medium'
                                  : 'text-text-secondary hover:text-text-primary hover:bg-elevated'
                              )}
                              aria-pressed={isIndActive}
                            >
                              {t(ind.label, locale)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <p className="px-4 py-2.5 border-t border-border-subtle text-xs text-text-muted">
        {ui('nDomains', locale, { n: allDomains.length })} · {ui('nCountries', locale, { n: AGGREGATE_DATA.length })}
      </p>
    </aside>
  );
});
