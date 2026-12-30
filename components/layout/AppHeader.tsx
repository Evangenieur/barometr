'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Share2, Info } from 'lucide-react';
import { Toast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils/cn';
import { useNavigation } from '@/lib/context/NavigationContext';
import { ui } from '@/lib/utils/i18n';
import { BAND_COLORS } from '@/lib/scoring';
import type { Locale } from '@/lib/domains/types';

interface AppHeaderProps {
  onShareClick?: () => void;
}

function BarometrLogo() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M4.5 18.5A10.5 10.5 0 0 1 8.4 6.1" stroke={BAND_COLORS.critical} strokeWidth="3.2" />
      <path d="M9.6 5.3A10.5 10.5 0 0 1 18.4 5.3" stroke={BAND_COLORS.fair} strokeWidth="3.2" />
      <path d="M19.6 6.1A10.5 10.5 0 0 1 23.5 18.5" stroke={BAND_COLORS.excellent} strokeWidth="3.2" />
      <line x1="14" y1="14.5" x2="19" y2="9.5" className="stroke-text-primary" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="14" cy="14.5" r="2.4" className="fill-text-primary" />
    </svg>
  );
}

const LOCALES: Array<{ id: Locale; name: string }> = [
  { id: 'fr', name: 'Français' },
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
];

export function AppHeader({ onShareClick }: AppHeaderProps) {
  const { locale, setLocale } = useNavigation();
  const [showToast, setShowToast] = useState(false);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShowToast(true);
    } catch {
      // fallback: select URL
    }
    onShareClick?.();
  };

  return (
    <>
      <header className="h-12 flex items-center px-4 gap-3 bg-surface border-b border-border-subtle flex-shrink-0 z-20">
        {/* Logo + title */}
        <div className="flex items-center gap-2 min-w-0">
          <BarometrLogo />
          <span className="text-md font-semibold text-text-primary tracking-tight">Barometr</span>
          <span className="hidden sm:block text-text-muted text-sm truncate ml-1">{ui('observatory', locale)}</span>
        </div>

        <div className="flex-1" />

        {/* Actions */}
        <nav className="flex items-center gap-1" aria-label="Actions">
          <Link
            href="/about"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors duration-100"
            aria-label={ui('about', locale)}
          >
            <Info size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{ui('about', locale)}</span>
          </Link>

          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors duration-100"
            aria-label={ui('share', locale)}
          >
            <Share2 size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{ui('share', locale)}</span>
          </button>

          <div className="flex items-center ml-2 p-[2px] rounded-md bg-base border border-border-subtle" role="group" aria-label={ui('language', locale)}>
            {LOCALES.map(({ id, name }) => (
              <button
                key={id}
                onClick={() => setLocale(id)}
                className={cn(
                  'h-[26px] px-2 rounded-[6px] text-xs font-medium uppercase transition-colors',
                  locale === id ? 'bg-overlay text-text-primary' : 'text-text-muted hover:text-text-primary'
                )}
                aria-label={name}
                aria-pressed={locale === id}
              >
                {id}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {showToast && (
        <Toast
          message={ui('linkCopied', locale)}
          type="success"
          duration={2000}
          onDismiss={() => setShowToast(false)}
        />
      )}
    </>
  );
}
