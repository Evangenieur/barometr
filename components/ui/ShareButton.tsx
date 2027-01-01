'use client';

import { ShareIcon } from '@/components/ui/ShareIcon';
import { Toast } from '@/components/ui/Toast';
import { useShareLink } from '@/lib/useShareLink';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

/** For the ranking, which covers the header and its own share button on small screens */
export function ShareButton({ locale, className }: { locale: Locale; className?: string }) {
  const { share, isShown, isFailed, message, isSending, dismiss } = useShareLink();
  return (
    <>
      <button
        onClick={(e) => { void share(e.currentTarget); }}
        data-keeps-replay
        className={cn('w-[28px] h-[28px] flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-colors flex-shrink-0', className)}
        aria-label={ui('share', locale)}
      >
        <ShareIcon size={17} isSending={isSending} locale={locale} />
      </button>
      {isShown && <Toast message={ui(message, locale)} type={isFailed ? 'error' : 'success'} duration={isFailed ? 5000 : 2000} onDismiss={dismiss} />}
    </>
  );
}
