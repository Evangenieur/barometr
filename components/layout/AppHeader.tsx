'use client';

import { forwardRef } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import { LanguageMenu } from '@/components/ui/LanguageMenu';
import { ShareIcon } from '@/components/ui/ShareIcon';
import { Toast } from '@/components/ui/Toast';
import { useShareLink } from '@/lib/useShareLink';
import { cn } from '@/lib/utils/cn';
import { useNavigation } from '@/lib/context/NavigationContext';
import { ui } from '@/lib/utils/i18n';
import { BAND_COLORS } from '@/lib/scoring';

interface AppHeaderProps {
  /** Current view, shown next to the logo on mobile */
  view: string;
  isMenuOpen: boolean;
  /** No room for the name of the view, which the open panel says */
  isTight?: boolean;
  onMenuToggle: () => void;
  onShareClick?: () => void;
  isInfoOpen: boolean;
  onInfoToggle: () => void;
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

export const AppHeader = forwardRef<HTMLButtonElement, AppHeaderProps>(function AppHeader(
  { view, isMenuOpen, isTight = false, onMenuToggle, onShareClick, isInfoOpen, onInfoToggle },
  menuButtonRef
) {
  const { locale } = useNavigation();
  const { share, isShown, isFailed, message, isSending, dismiss } = useShareLink();

  const handleShare = async (button: Element) => {
    await share(button);
    onShareClick?.();
  };

  const action = 'w-[38px] h-[44px] md:w-[34px] md:h-[34px] flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-white/10 transition-colors duration-100';

  return (
    <>
      {/* No bar of its own: over the map on mobile, at the top of the menu from tablets up */}
      <header data-turns className="map-ink absolute top-0 start-0 end-0 md:end-auto md:w-[264px] h-12 flex items-center ps-2 pe-1.5 md:ps-4 md:pe-2 z-[45] pointer-events-none">
        {/* Mobile: the logo and the name of the view open the menu */}
        <button
          ref={menuButtonRef}
          onClick={onMenuToggle}
          aria-expanded={isMenuOpen}
          aria-controls={MENU_ID}
          className="pointer-events-auto md:hidden flex items-center gap-2 min-w-0 h-[44px] px-1.5 rounded-lg text-start transition-colors active:bg-white/10"
        >
          <span className="flex-shrink-0"><BarometrLogo /></span>
          <span className="min-w-0 leading-tight">
            <span className="sr-only">{ui('menu', locale)} </span>
            <span className={isMenuOpen ? 'block text-md font-semibold text-text-primary tracking-tight' : 'sr-only'}>Barometr</span>
            {!isMenuOpen && <span className={isTight ? 'sr-only' : undefined}><span className="text-sm font-medium leading-[1.2] text-text-primary line-clamp-2 low:max-w-[150px]">{view}</span></span>}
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
        <nav className={cn('pointer-events-auto flex items-center flex-shrink-0 ms-auto', isMenuOpen && 'invisible md:visible')} aria-label={ui('actions', locale)}>
          <button onClick={onInfoToggle} aria-expanded={isInfoOpen} className={cn(action, isInfoOpen && 'text-text-primary bg-white/10')} aria-label={ui('about', locale)} title={ui('about', locale)}>
            <Info size={17} aria-hidden="true" />
          </button>

          <button onClick={(e) => { void handleShare(e.currentTarget); }} data-keeps-replay className={action} aria-label={ui('share', locale)} title={ui('share', locale)}>
            <ShareIcon size={16} isMain isSending={isSending} locale={locale} />
          </button>

          <LanguageMenu className={action} />
        </nav>
      </header>

      {isShown && (
        <Toast
          message={ui(message, locale)}
          type={isFailed ? 'error' : 'success'}
          duration={isFailed ? 5000 : 6000}
          onDismiss={dismiss}
          action={isFailed ? undefined : { label: ui('imageDownload', locale), run: () => { void import('@/lib/video/make').then(({ saveImage }) => saveImage(locale)).catch(console.error); } }}
        />
      )}
    </>
  );
});
