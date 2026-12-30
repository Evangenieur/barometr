'use client';

import { forwardRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Share2, Info } from 'lucide-react';
import { Toast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils/cn';
import { useNavigation } from '@/lib/context/NavigationContext';
import { ui } from '@/lib/utils/i18n';
import { BAND_COLORS } from '@/lib/scoring';
import type { Locale } from '@/lib/domains/types';

interface AppHeaderProps {
  /** Current view, shown under the name on mobile */
  view: string;
  isMenuOpen: boolean;
  onMenuToggle: () => void;
  onShareClick?: () => void;
}

/** Id of the mobile menu that the logo opens */
export const MENU_ID = 'mobile-menu';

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

export const AppHeader = forwardRef<HTMLButtonElement, AppHeaderProps>(function AppHeader(
  { view, isMenuOpen, onMenuToggle, onShareClick },
  menuButtonRef
) {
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
      <header className="h-12 flex items-center px-2 md:px-4 gap-2 md:gap-3 bg-surface border-b border-border-subtle flex-shrink-0 z-20">
        {/* Mobile: the logo opens the menu */}
        <button
          ref={menuButtonRef}
          onClick={onMenuToggle}
          aria-expanded={isMenuOpen}
          aria-controls={MENU_ID}
          className={cn(
            'md:hidden flex items-center gap-2 min-w-0 h-[40px] pl-1.5 pr-2 rounded-md border border-border-default text-left transition-colors hover:bg-elevated',
            isMenuOpen ? 'bg-elevated' : 'bg-base'
          )}
        >
          <span className="flex-shrink-0"><BarometrLogo /></span>
          <span className="min-w-0 leading-tight">
            <span className="sr-only">{ui('menu', locale)} </span>
            <span className="block text-sm font-semibold text-text-primary tracking-tight truncate">Barometr</span>
            <span className="block text-2xs text-text-secondary truncate">{view}</span>
          </span>
          <ChevronDown
            size={16}
            className={cn('flex-shrink-0 text-text-secondary transition-transform duration-200', isMenuOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        {/* Logo + title: from tablets up, the menu is always there */}
        <div className="hidden md:flex items-center gap-2 min-w-0">
          <BarometrLogo />
          <span className="text-md font-semibold text-text-primary tracking-tight">Barometr</span>
          <span className="hidden sm:block text-text-muted text-sm truncate ml-1">{ui('observatory', locale)}</span>
        </div>

        <div className="hidden md:block flex-1" />

        {/* Actions */}
        <nav className="flex items-center md:gap-1 flex-shrink-0 ml-auto" aria-label="Actions">
          <Link
            href="/about"
            className="flex items-center gap-1.5 px-2 min-[360px]:px-2.5 sm:px-3 py-1.5 rounded-md text-sm text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors duration-100"
            aria-label={ui('about', locale)}
          >
            <Info size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{ui('about', locale)}</span>
          </Link>

          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 px-2 min-[360px]:px-2.5 sm:px-3 py-1.5 rounded-md text-sm text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors duration-100"
            aria-label={ui('share', locale)}
          >
            <Share2 size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{ui('share', locale)}</span>
          </button>

          {/* The native list opens over the code: full names, and the phone's own picker */}
          <div className="relative flex items-center gap-1 ml-1 md:ml-2 h-[32px] pl-2.5 pr-1.5 rounded-md bg-base border border-border-default text-xs font-medium text-text-primary transition-colors hover:bg-elevated focus-within:ring-2 focus-within:ring-accent-blue">
            <span className="uppercase" aria-hidden="true">{locale}</span>
            <ChevronDown size={14} className="text-text-secondary" aria-hidden="true" />
            <select
              value={locale}
              onChange={(e) => {
                const next = LOCALES.find(({ id }) => id === e.target.value);
                if (next) setLocale(next.id);
              }}
              aria-label={ui('language', locale)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              {LOCALES.map(({ id, name }) => (
                <option key={id} value={id} className="bg-surface text-text-primary">{name}</option>
              ))}
            </select>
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
});
