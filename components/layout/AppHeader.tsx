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
  /** Current view, shown next to the logo on mobile */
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

  const action = 'w-[38px] h-[44px] md:w-[34px] md:h-[34px] flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/10 transition-colors duration-100';

  return (
    <>
      {/* No bar of its own: over the map on mobile, at the top of the menu from tablets up */}
      <header className="map-ink absolute top-0 left-0 right-0 md:right-auto md:w-[264px] h-12 flex items-center pl-2 pr-1.5 md:pl-4 md:pr-2 z-[45] pointer-events-none">
        {/* Mobile: the logo and the name of the view open the menu */}
        <button
          ref={menuButtonRef}
          onClick={onMenuToggle}
          aria-expanded={isMenuOpen}
          aria-controls={MENU_ID}
          className="pointer-events-auto md:hidden flex items-center gap-2 min-w-0 h-[44px] px-1.5 rounded-lg text-left transition-colors active:bg-white/10"
        >
          <span className="flex-shrink-0"><BarometrLogo /></span>
          <span className="min-w-0 leading-tight">
            <span className="sr-only">{ui('menu', locale)} </span>
            <span className={isMenuOpen ? 'block text-md font-semibold text-text-primary tracking-tight' : 'sr-only'}>Barometr</span>
            {!isMenuOpen && <span className="text-sm font-medium leading-[1.2] text-text-primary line-clamp-2">{view}</span>}
          </span>
          <ChevronDown
            size={16}
            className={cn('flex-shrink-0 text-text-secondary transition-transform duration-200', isMenuOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        <div className="hidden md:flex items-center gap-2 min-w-0">
          <BarometrLogo />
          <span className="text-md font-semibold text-text-primary tracking-tight">Barometr</span>
        </div>

        {/* Actions */}
        <nav className={cn('pointer-events-auto flex items-center flex-shrink-0 ml-auto', isMenuOpen && 'max-md:invisible')} aria-label="Actions">
          <Link href="/about" className={action} aria-label={ui('about', locale)} title={ui('about', locale)}>
            <Info size={17} aria-hidden="true" />
          </Link>

          <button onClick={handleShare} className={action} aria-label={ui('share', locale)} title={ui('share', locale)}>
            <Share2 size={16} aria-hidden="true" />
          </button>

          {/* The native list opens over the code: full names, and the phone's own picker */}
          <div className={cn(action, 'relative text-xs font-medium focus-within:ring-2 focus-within:ring-accent-blue')}>
            <span className="uppercase" aria-hidden="true">{locale}</span>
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
