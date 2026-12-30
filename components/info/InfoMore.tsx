import Link from 'next/link';
import { BookOpen, ChevronRight, CodeXml, ExternalLink, LayoutGrid, Library, Link2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { REPOSITORY } from '@/lib/about';
import { getAllDomains } from '@/lib/domains/registry';
import { infoText } from '@/lib/info/infoText';
import { localeInfo } from '@/lib/i18n/locales';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/domains/types';

interface RowProps { icon: LucideIcon; title: string; text: string; href: string }

function Row({ icon: Icon, title, text, href }: RowProps) {
  const isExternal = href.startsWith('http');
  const className = 'flex items-center gap-3 min-h-[48px] px-2 py-1.5 rounded-md hover:bg-white/5 transition-colors';
  const content = (
    <>
      <Icon size={18} strokeWidth={1.75} className="flex-shrink-0 text-accent-blue" aria-hidden="true" />
      <span className="flex-1 min-w-0 leading-snug">
        <span className="block text-base text-text-primary">{title}</span>
        <span className="block text-xs text-text-muted">{text}</span>
      </span>
      {isExternal
        ? <ExternalLink size={14} className="flex-shrink-0 text-text-muted" aria-hidden="true" />
        : <ChevronRight size={16} className="flex-shrink-0 text-text-muted rtl:rotate-180" aria-hidden="true" />}
    </>
  );
  return (
    <li>
      {isExternal
        ? <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{content}</a>
        : <Link href={href} className={className}>{content}</Link>}
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-text-primary mb-1">{title}</h2>
      <ul className="-mx-2">{children}</ul>
    </section>
  );
}

/** For those who want more: the whole method, the publishers, and how to take part */
export function InfoMore({ view, locale }: { /** What the map shows, for the title of a message */ view: string; locale: Locale }) {
  const tx = infoText(locale);
  const domains = getAllDomains();
  const about = (section: string) => `/about${locale === 'fr' ? '' : `?lang=${locale}`}#${section}`;
  // The message starts with the page in view, so that the reader does not have to describe it
  const issue = (title: string, ask: string) => `${REPOSITORY}/issues/new?${new URLSearchParams({
    title: `${title}${localeInfo(locale).colon}${view}`,
    body: `${tx('issuePage', { url: window.location.href })}\n\n${ask}\n\n`,
  })}`;

  return (
    <div className="space-y-5">
      <Group title={tx('understand')}>
        <Row icon={BookOpen} title={tx('method')} text={tx('methodText')} href={about('method')} />
        <Row
          icon={LayoutGrid}
          title={tx('allDomains')}
          text={tx('allDomainsText', { domains: domains.length, indicators: domains.reduce((n, m) => n + m.definition.indicators.length, 0) })}
          href={about('domains')}
        />
        <Row icon={Library} title={tx('sources')} text={tx('sourcesText')} href={about('sources')} />
      </Group>
      <Group title={tx('contribute')}>
        <Row icon={TriangleAlert} title={tx('report')} text={tx('reportText')} href={issue(tx('report'), tx('issueWrong'))} />
        <Row icon={Link2} title={tx('suggest')} text={tx('suggestText')} href={issue(tx('suggest'), tx('issueLink'))} />
        <Row icon={CodeXml} title={tx('code')} text={tx('codeText')} href={REPOSITORY} />
      </Group>
      <p className="text-xs text-text-muted text-pretty">{tx('github')}</p>
    </div>
  );
}
