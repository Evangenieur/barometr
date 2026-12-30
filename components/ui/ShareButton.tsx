'use client';

import { Share2 } from 'lucide-react';
import { Toast } from '@/components/ui/Toast';
import { useShareLink } from '@/lib/useShareLink';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

/** For the panels that cover the header, and its own share button, on small screens */
export function ShareButton({ locale, className }: { locale: Locale; className?: string }) {
  const { share, isCopied, hasMoves, dismiss } = useShareLink();
  return (
    <>
      <button
        onClick={share}
        data-keeps-replay
        className={cn('w-[28px] h-[28px] flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-colors flex-shrink-0', className)}
        aria-label={ui('share', locale)}
      >
        <Share2 size={17} aria-hidden="true" />
      </button>
      {isCopied && <Toast message={ui(hasMoves ? 'linkCopiedMoves' : 'linkCopied', locale)} type="success" onDismiss={dismiss} />}
    </>
  );
}
